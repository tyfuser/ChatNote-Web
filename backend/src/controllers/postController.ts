import { Request, Response } from 'express';
import { body, param } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError, sendPaginated } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { callAI, getAIOptions } from '../services/aiProviderService.js';

// Validation rules
export const createPostValidation = [
  body('title').trim().notEmpty().withMessage('请输入帖子标题'),
  body('content').trim().notEmpty().withMessage('请输入帖子内容'),
];

export const updatePostValidation = [
  param('id').notEmpty().withMessage('帖子ID不能为空'),
];

export const suggestTitleValidation = [
  // content is optional - can derive from noteIds/cardIds
  body('content').optional().trim(),
];

/**
 * Get public posts (community discovery)
 * GET /api/posts
 */
export const getPosts = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const sort = req.query.sort as string || 'latest'; // latest, popular
  const tag = req.query.tag as string | undefined;
  const userId = req.query.userId as string | undefined;
  
  const where: any = {
    isPublic: true,
  };
  
  // Filter by tag
  if (tag) {
    where.tags = {
      some: { name: tag },
    };
  }
  
  // Filter by user
  if (userId) {
    where.userId = userId;
  }
  
  const orderBy = sort === 'popular' 
    ? [{ likeCount: 'desc' as const }, { viewCount: 'desc' as const }]
    : [{ createdAt: 'desc' as const }];
  
  const [posts, total] = await Promise.all([
    prisma.post.findMany({
      where,
      include: {
        user: {
          select: { id: true, name: true, avatar: true },
        },
        tags: {
          select: { name: true },
        },
        embeddedNotes: {
          select: { generatedNoteId: true },
        },
        embeddedCards: {
          select: { cardId: true },
        },
        embeddedCategories: {
          select: { categoryId: true },
        },
        _count: {
          select: { comments: true, likes: true, favorites: true },
        },
      },
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.post.count({ where }),
  ]);
  
  // Check if current user has liked/favorited
  const currentUserId = req.user?.id;
  let postsWithUserState = posts;
  
  if (currentUserId) {
    const [userLikes, userFavorites] = await Promise.all([
      prisma.postLike.findMany({
        where: { userId: currentUserId, postId: { in: posts.map(p => p.id) } },
      }),
      prisma.postFavorite.findMany({
        where: { userId: currentUserId, postId: { in: posts.map(p => p.id) } },
      }),
    ]);
    
    const likedIds = new Set(userLikes.map(l => l.postId));
    const favoritedIds = new Set(userFavorites.map(f => f.postId));
    
    postsWithUserState = posts.map(p => ({
      ...p,
      isLiked: likedIds.has(p.id),
      isFavorited: favoritedIds.has(p.id),
    }));
  }
  
  sendPaginated(res, postsWithUserState, page, limit, total);
});

/**
 * Get single post with full details
 * GET /api/posts/:id
 */
export const getPost = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?.id;
  
  const post = await prisma.post.findUnique({
    where: { id },
    include: {
      user: {
        select: { id: true, name: true, avatar: true, bio: true },
      },
      tags: {
        select: { name: true },
      },
      embeddedNotes: {
        include: {
          generatedNote: {
            select: {
              id: true,
              markdown: true,
              categoryName: true,
              conversationCount: true,
              createdAt: true,
            },
          },
        },
        orderBy: { order: 'asc' },
      },
      embeddedCards: {
        include: {
          card: {
            select: {
              id: true,
              front: true,
              back: true,
              createdAt: true,
            },
          },
        },
        orderBy: { order: 'asc' },
      },
      embeddedCategories: {
        include: {
          category: {
            select: {
              id: true,
              name: true,
              color: true,
              description: true,
              _count: {
                select: { conversations: true, cards: true },
              },
            },
          },
        },
        orderBy: { order: 'asc' },
      },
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
  
  if (!post) {
    return sendError(res, '帖子不存在', 404);
  }
  
  // Check if private post belongs to user
  if (!post.isPublic && post.userId !== userId) {
    return sendError(res, '无权访问此帖子', 403);
  }
  
  // Increment view count
  await prisma.post.update({
    where: { id },
    data: { viewCount: { increment: 1 } },
  });
  
  // Check if user has liked/favorited
  let isLiked = false;
  let isFavorited = false;
  
  if (userId) {
    const [like, favorite] = await Promise.all([
      prisma.postLike.findUnique({
        where: { userId_postId: { userId, postId: id } },
      }),
      prisma.postFavorite.findUnique({
        where: { userId_postId: { userId, postId: id } },
      }),
    ]);
    isLiked = !!like;
    isFavorited = !!favorite;
  }
  
  sendSuccess(res, { ...post, isLiked, isFavorited });
});

/**
 * Create new post
 * POST /api/posts
 */
export const createPost = asyncHandler(async (req: Request, res: Response) => {
  const { title, content, isPublic = true, allowFork = true, tags, noteIds, cardIds, categoryIds } = req.body;
  
  // Verify ownership of embedded content
  if (noteIds?.length > 0) {
    const notes = await prisma.generatedNote.findMany({
      where: { id: { in: noteIds }, userId: req.user!.id },
    });
    if (notes.length !== noteIds.length) {
      return sendError(res, '部分思维导图不存在或无权嵌入', 400);
    }
  }
  
  if (cardIds?.length > 0) {
    const cards = await prisma.knowledgeCard.findMany({
      where: { id: { in: cardIds }, userId: req.user!.id },
    });
    if (cards.length !== cardIds.length) {
      return sendError(res, '部分知识卡片不存在或无权嵌入', 400);
    }
  }
  
  // Verify ownership of categories (excluding null for uncategorized)
  if (categoryIds?.length > 0) {
    const realCategoryIds = categoryIds.filter((id: string | null) => id !== null);
    if (realCategoryIds.length > 0) {
      const categories = await prisma.category.findMany({
        where: { id: { in: realCategoryIds }, userId: req.user!.id },
      });
      if (categories.length !== realCategoryIds.length) {
        return sendError(res, '部分分区不存在或无权嵌入', 400);
      }
    }
  }
  
  const post = await prisma.post.create({
    data: {
      title,
      content,
      isPublic,
      allowFork,
      userId: req.user!.id,
      tags: tags?.length > 0 ? {
        create: tags.map((name: string) => ({ name })),
      } : undefined,
      embeddedNotes: noteIds?.length > 0 ? {
        create: noteIds.map((id: string, index: number) => ({
          generatedNoteId: id,
          order: index,
        })),
      } : undefined,
      embeddedCards: cardIds?.length > 0 ? {
        create: cardIds.map((id: string, index: number) => ({
          cardId: id,
          order: index,
        })),
      } : undefined,
      embeddedCategories: categoryIds?.length > 0 ? {
        create: categoryIds.map((id: string | null, index: number) => ({
          categoryId: id,
          order: index,
        })),
      } : undefined,
    },
    include: {
      user: {
        select: { id: true, name: true, avatar: true },
      },
      tags: true,
      embeddedNotes: true,
      embeddedCards: true,
      embeddedCategories: true,
    },
  });
  
  sendSuccess(res, post, 201);
});

/**
 * Update post
 * PUT /api/posts/:id
 */
export const updatePost = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { title, content, isPublic, allowFork, tags, noteIds, cardIds, categoryIds } = req.body;
  
  // Check ownership
  const existing = await prisma.post.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '帖子不存在', 404);
  }
  
  // Update post with transaction for embeds
  const post = await prisma.$transaction(async (tx) => {
    // Delete existing tags and embeds if new ones provided
    if (tags !== undefined) {
      await tx.postTag.deleteMany({ where: { postId: id } });
    }
    if (noteIds !== undefined) {
      await tx.postNote.deleteMany({ where: { postId: id } });
    }
    if (cardIds !== undefined) {
      await tx.postCard.deleteMany({ where: { postId: id } });
    }
    if (categoryIds !== undefined) {
      await tx.postCategory.deleteMany({ where: { postId: id } });
    }
    
    return tx.post.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(content && { content }),
        ...(isPublic !== undefined && { isPublic }),
        ...(allowFork !== undefined && { allowFork }),
        ...(tags !== undefined && tags.length > 0 && {
          tags: {
            create: tags.map((name: string) => ({ name })),
          },
        }),
        ...(noteIds !== undefined && noteIds.length > 0 && {
          embeddedNotes: {
            create: noteIds.map((noteId: string, index: number) => ({
              generatedNoteId: noteId,
              order: index,
            })),
          },
        }),
        ...(cardIds !== undefined && cardIds.length > 0 && {
          embeddedCards: {
            create: cardIds.map((cardId: string, index: number) => ({
              cardId,
              order: index,
            })),
          },
        }),
        ...(categoryIds !== undefined && categoryIds.length > 0 && {
          embeddedCategories: {
            create: categoryIds.map((catId: string | null, index: number) => ({
              categoryId: catId,
              order: index,
            })),
          },
        }),
      },
      include: {
        tags: true,
        embeddedNotes: true,
        embeddedCards: true,
        embeddedCategories: true,
      },
    });
  });
  
  sendSuccess(res, post);
});

/**
 * Delete post
 * DELETE /api/posts/:id
 */
export const deletePost = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  // Check ownership
  const existing = await prisma.post.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '帖子不存在', 404);
  }
  
  await prisma.post.delete({ where: { id } });
  
  sendSuccess(res, { message: '帖子已删除' });
});

/**
 * Toggle like on post
 * POST /api/posts/:id/like
 */
export const toggleLike = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  // Check if post exists
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) {
    return sendError(res, '帖子不存在', 404);
  }
  
  // Check if already liked
  const existingLike = await prisma.postLike.findUnique({
    where: { userId_postId: { userId, postId: id } },
  });
  
  if (existingLike) {
    // Unlike
    await prisma.$transaction([
      prisma.postLike.delete({
        where: { userId_postId: { userId, postId: id } },
      }),
      prisma.post.update({
        where: { id },
        data: { likeCount: { decrement: 1 } },
      }),
    ]);
    sendSuccess(res, { liked: false });
  } else {
    // Like
    await prisma.$transaction([
      prisma.postLike.create({
        data: { userId, postId: id },
      }),
      prisma.post.update({
        where: { id },
        data: { likeCount: { increment: 1 } },
      }),
    ]);
    sendSuccess(res, { liked: true });
  }
});

/**
 * Toggle favorite on post
 * POST /api/posts/:id/favorite
 */
export const toggleFavorite = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  // Check if post exists
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) {
    return sendError(res, '帖子不存在', 404);
  }
  
  // Check if already favorited
  const existingFavorite = await prisma.postFavorite.findUnique({
    where: { userId_postId: { userId, postId: id } },
  });
  
  if (existingFavorite) {
    await prisma.postFavorite.delete({
      where: { userId_postId: { userId, postId: id } },
    });
    sendSuccess(res, { favorited: false });
  } else {
    await prisma.postFavorite.create({
      data: { userId, postId: id },
    });
    sendSuccess(res, { favorited: true });
  }
});

/**
 * Add comment to post
 * POST /api/posts/:id/comments
 */
export const addComment = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { content, parentId } = req.body;
  
  if (!content?.trim()) {
    return sendError(res, '评论内容不能为空', 400);
  }
  
  // Check if post exists
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post) {
    return sendError(res, '帖子不存在', 404);
  }
  
  // If replying, check parent comment exists
  if (parentId) {
    const parentComment = await prisma.postComment.findUnique({ where: { id: parentId } });
    if (!parentComment || parentComment.postId !== id) {
      return sendError(res, '父评论不存在', 404);
    }
  }
  
  const comment = await prisma.postComment.create({
    data: {
      content,
      userId: req.user!.id,
      postId: id,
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
 * DELETE /api/posts/:postId/comments/:commentId
 */
export const deleteComment = asyncHandler(async (req: Request, res: Response) => {
  const { commentId } = req.params;
  
  // Check ownership
  const comment = await prisma.postComment.findFirst({
    where: { id: commentId, userId: req.user!.id },
  });
  
  if (!comment) {
    return sendError(res, '评论不存在或无权删除', 404);
  }
  
  await prisma.postComment.delete({ where: { id: commentId } });
  
  sendSuccess(res, { message: '评论已删除' });
});

/**
 * Get user's posts
 * GET /api/posts/my
 */
export const getMyPosts = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  
  const where = { userId: req.user!.id };
  
  const [posts, total] = await Promise.all([
    prisma.post.findMany({
      where,
      include: {
        tags: true,
        _count: {
          select: { comments: true, likes: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.post.count({ where }),
  ]);
  
  sendPaginated(res, posts, page, limit, total);
});

/**
 * Get user's favorite posts
 * GET /api/posts/favorites
 */
export const getMyFavorites = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  
  const [favorites, total] = await Promise.all([
    prisma.postFavorite.findMany({
      where: { userId: req.user!.id },
      include: {
        post: {
          include: {
            user: {
              select: { id: true, name: true, avatar: true },
            },
            tags: true,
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
    prisma.postFavorite.count({ where: { userId: req.user!.id } }),
  ]);
  
  const posts = favorites.map(f => f.post);
  sendPaginated(res, posts, page, limit, total);
});

/**
 * AI suggest title based on content
 * POST /api/posts/suggest-title
 */
export const suggestTitle = asyncHandler(async (req: Request, res: Response) => {
  const { content, noteIds, cardIds, categoryIds } = req.body;
  
  // Build context from embedded content
  let fullContent = content || '';
  
  if (noteIds?.length > 0) {
    const notes = await prisma.generatedNote.findMany({
      where: { id: { in: noteIds } },
      select: { categoryName: true, markdown: true },
    });
    for (const note of notes) {
      fullContent += `\n\n思维导图 - ${note.categoryName}:\n${note.markdown.substring(0, 500)}...`;
    }
  }
  
  if (cardIds?.length > 0) {
    const cards = await prisma.knowledgeCard.findMany({
      where: { id: { in: cardIds } },
      select: { front: true, back: true },
    });
    for (const card of cards) {
      fullContent += `\n\n知识卡片:\n问: ${card.front}\n答: ${card.back.substring(0, 200)}...`;
    }
  }
  
  // Add category context
  if (categoryIds?.length > 0) {
    const realCategoryIds = categoryIds.filter((id: string | null) => id !== null);
    const hasUncategorized = categoryIds.includes(null);
    
    if (realCategoryIds.length > 0) {
      const categories = await prisma.category.findMany({
        where: { id: { in: realCategoryIds } },
        select: { name: true, description: true },
      });
      for (const cat of categories) {
        fullContent += `\n\n分区 - ${cat.name}${cat.description ? `: ${cat.description}` : ''}`;
      }
    }
    
    if (hasUncategorized) {
      fullContent += `\n\n包含未分区的对话内容`;
    }
  }
  
  if (!fullContent.trim()) {
    return sendError(res, '请提供内容以生成标题', 400);
  }
  
  try {
    const aiOptions = await getAIOptions(req.user!.id, {});
    
    const systemPrompt = `你是一个帮助用户为社区帖子生成标题的助手。
根据用户提供的内容，生成3个简洁、吸引人的标题建议。
每个标题应该：
- 简洁明了（不超过30个字符）
- 能够准确概括内容主题
- 具有一定的吸引力

请直接输出3个标题，每行一个，不要编号或其他格式。`;
    
    const response = await callAI(aiOptions, systemPrompt, fullContent.substring(0, 2000), 200);
    
    // Parse response - each line is a title suggestion
    const titles = response.split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0 && line.length <= 50)
      .slice(0, 3);
    
    sendSuccess(res, { titles });
  } catch (error) {
    console.error('[PostController] AI title suggestion failed:', error);
    sendError(res, '标题生成失败，请稍后重试', 500);
  }
});

/**
 * Get popular tags
 * GET /api/posts/tags/popular
 */
export const getPopularTags = asyncHandler(async (req: Request, res: Response) => {
  const limit = parseInt(req.query.limit as string) || 20;
  
  const tags = await prisma.postTag.groupBy({
    by: ['name'],
    _count: {
      name: true,
    },
    orderBy: {
      _count: {
        name: 'desc',
      },
    },
    take: limit,
  });
  
  sendSuccess(res, tags.map(t => ({
    name: t.name,
    count: t._count.name,
  })));
});
