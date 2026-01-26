import { Request, Response } from 'express';
import { body, param } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError, sendPaginated } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

// Validation rules
export const createShareValidation = [
  body('type').isIn(['conversation', 'card']).withMessage('分享类型必须是conversation或card'),
  body('contentId').notEmpty().withMessage('请指定要分享的内容ID'),
  body('title').trim().notEmpty().withMessage('请输入分享标题'),
];

export const createCommentValidation = [
  param('id').notEmpty().withMessage('分享ID不能为空'),
  body('content').trim().notEmpty().withMessage('评论内容不能为空'),
];

/**
 * Get public shares (community discovery)
 * GET /api/shares
 */
export const getPublicShares = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const type = req.query.type as string | undefined;
  const sort = req.query.sort as string || 'latest'; // latest, popular
  
  const where = {
    isPublic: true,
    ...(type && { type }),
  };
  
  const orderBy = sort === 'popular' 
    ? [{ likeCount: 'desc' as const }, { viewCount: 'desc' as const }]
    : [{ createdAt: 'desc' as const }];
  
  const [shares, total] = await Promise.all([
    prisma.share.findMany({
      where,
      include: {
        user: {
          select: { id: true, name: true, avatar: true },
        },
        _count: {
          select: { comments: true, likes: true },
        },
      },
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.share.count({ where }),
  ]);
  
  sendPaginated(res, shares, page, limit, total);
});

/**
 * Get share detail
 * GET /api/shares/:id
 */
export const getShare = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?.id;
  
  const share = await prisma.share.findUnique({
    where: { id },
    include: {
      user: {
        select: { id: true, name: true, avatar: true, bio: true },
      },
      conversation: {
        include: {
          messages: {
            orderBy: { timestamp: 'asc' },
          },
        },
      },
      card: true,
      comments: {
        where: { parentId: null },
        include: {
          user: {
            select: { id: true, name: true, avatar: true },
          },
          replies: {
            include: {
              user: {
                select: { id: true, name: true, avatar: true },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
      _count: {
        select: { comments: true, likes: true, favorites: true },
      },
    },
  });
  
  if (!share) {
    return sendError(res, '分享不存在', 404);
  }
  
  // Check if private share belongs to user
  if (!share.isPublic && share.userId !== userId) {
    return sendError(res, '无权访问此分享', 403);
  }
  
  // Increment view count
  await prisma.share.update({
    where: { id },
    data: { viewCount: { increment: 1 } },
  });
  
  // Check if user has liked/favorited
  let isLiked = false;
  let isFavorited = false;
  
  if (userId) {
    const [like, favorite] = await Promise.all([
      prisma.like.findUnique({
        where: { userId_shareId: { userId, shareId: id } },
      }),
      prisma.favorite.findUnique({
        where: { userId_shareId: { userId, shareId: id } },
      }),
    ]);
    isLiked = !!like;
    isFavorited = !!favorite;
  }
  
  sendSuccess(res, { ...share, isLiked, isFavorited });
});

/**
 * Create new share
 * POST /api/shares
 */
export const createShare = asyncHandler(async (req: Request, res: Response) => {
  const { type, contentId, title, description, isPublic = true } = req.body;
  
  // Verify content ownership
  if (type === 'conversation') {
    const conversation = await prisma.conversation.findFirst({
      where: { id: contentId, userId: req.user!.id },
    });
    if (!conversation) {
      return sendError(res, '对话不存在或无权分享', 404);
    }
  } else if (type === 'card') {
    const card = await prisma.knowledgeCard.findFirst({
      where: { id: contentId, userId: req.user!.id },
    });
    if (!card) {
      return sendError(res, '卡片不存在或无权分享', 404);
    }
  }
  
  const share = await prisma.share.create({
    data: {
      type,
      title,
      description,
      isPublic,
      userId: req.user!.id,
      ...(type === 'conversation' && { conversationId: contentId }),
      ...(type === 'card' && { cardId: contentId }),
    },
    include: {
      user: {
        select: { id: true, name: true, avatar: true },
      },
    },
  });
  
  sendSuccess(res, share, 201);
});

/**
 * Update share
 * PUT /api/shares/:id
 */
export const updateShare = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { title, description, isPublic } = req.body;
  
  // Check ownership
  const existing = await prisma.share.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '分享不存在', 404);
  }
  
  const share = await prisma.share.update({
    where: { id },
    data: {
      ...(title && { title }),
      ...(description !== undefined && { description }),
      ...(isPublic !== undefined && { isPublic }),
    },
  });
  
  sendSuccess(res, share);
});

/**
 * Delete share
 * DELETE /api/shares/:id
 */
export const deleteShare = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  // Check ownership
  const existing = await prisma.share.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '分享不存在', 404);
  }
  
  await prisma.share.delete({ where: { id } });
  
  sendSuccess(res, { message: '分享已删除' });
});

/**
 * Toggle like on share
 * POST /api/shares/:id/like
 */
export const toggleLike = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  // Check if share exists
  const share = await prisma.share.findUnique({ where: { id } });
  if (!share) {
    return sendError(res, '分享不存在', 404);
  }
  
  // Check if already liked
  const existingLike = await prisma.like.findUnique({
    where: { userId_shareId: { userId, shareId: id } },
  });
  
  if (existingLike) {
    // Unlike
    await prisma.$transaction([
      prisma.like.delete({
        where: { userId_shareId: { userId, shareId: id } },
      }),
      prisma.share.update({
        where: { id },
        data: { likeCount: { decrement: 1 } },
      }),
    ]);
    sendSuccess(res, { liked: false });
  } else {
    // Like
    await prisma.$transaction([
      prisma.like.create({
        data: { userId, shareId: id },
      }),
      prisma.share.update({
        where: { id },
        data: { likeCount: { increment: 1 } },
      }),
    ]);
    sendSuccess(res, { liked: true });
  }
});

/**
 * Toggle favorite on share
 * POST /api/shares/:id/favorite
 */
export const toggleFavorite = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  // Check if share exists
  const share = await prisma.share.findUnique({ where: { id } });
  if (!share) {
    return sendError(res, '分享不存在', 404);
  }
  
  // Check if already favorited
  const existingFavorite = await prisma.favorite.findUnique({
    where: { userId_shareId: { userId, shareId: id } },
  });
  
  if (existingFavorite) {
    await prisma.favorite.delete({
      where: { userId_shareId: { userId, shareId: id } },
    });
    sendSuccess(res, { favorited: false });
  } else {
    await prisma.favorite.create({
      data: { userId, shareId: id },
    });
    sendSuccess(res, { favorited: true });
  }
});

/**
 * Add comment to share
 * POST /api/shares/:id/comments
 */
export const addComment = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { content, parentId } = req.body;
  
  // Check if share exists
  const share = await prisma.share.findUnique({ where: { id } });
  if (!share) {
    return sendError(res, '分享不存在', 404);
  }
  
  // If replying, check parent comment exists
  if (parentId) {
    const parentComment = await prisma.comment.findUnique({ where: { id: parentId } });
    if (!parentComment || parentComment.shareId !== id) {
      return sendError(res, '父评论不存在', 404);
    }
  }
  
  const comment = await prisma.comment.create({
    data: {
      content,
      userId: req.user!.id,
      shareId: id,
      parentId,
    },
    include: {
      user: {
        select: { id: true, name: true, avatar: true },
      },
    },
  });
  
  sendSuccess(res, comment, 201);
});

/**
 * Delete comment
 * DELETE /api/shares/:shareId/comments/:commentId
 */
export const deleteComment = asyncHandler(async (req: Request, res: Response) => {
  const { commentId } = req.params;
  
  // Check ownership
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, userId: req.user!.id },
  });
  
  if (!comment) {
    return sendError(res, '评论不存在或无权删除', 404);
  }
  
  await prisma.comment.delete({ where: { id: commentId } });
  
  sendSuccess(res, { message: '评论已删除' });
});

/**
 * Get user's shares
 * GET /api/shares/my
 */
export const getMyShares = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  
  const where = { userId: req.user!.id };
  
  const [shares, total] = await Promise.all([
    prisma.share.findMany({
      where,
      include: {
        _count: {
          select: { comments: true, likes: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.share.count({ where }),
  ]);
  
  sendPaginated(res, shares, page, limit, total);
});

/**
 * Get user's favorites
 * GET /api/shares/favorites
 */
export const getMyFavorites = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  
  const [favorites, total] = await Promise.all([
    prisma.favorite.findMany({
      where: { userId: req.user!.id },
      include: {
        share: {
          include: {
            user: {
              select: { id: true, name: true, avatar: true },
            },
            _count: {
              select: { comments: true, likes: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.favorite.count({ where: { userId: req.user!.id } }),
  ]);
  
  const shares = favorites.map(f => f.share);
  sendPaginated(res, shares, page, limit, total);
});
