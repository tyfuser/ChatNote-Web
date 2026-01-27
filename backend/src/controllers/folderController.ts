/**
 * Folder Controller
 * 
 * Handles card folder CRUD and statistics operations
 */

import { Request, Response } from 'express';
import { body, query } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

// ============================================================
// Validation Rules
// ============================================================

export const createFolderValidation = [
  body('name').trim().notEmpty().withMessage('文件夹名称不能为空'),
  body('categoryId').notEmpty().withMessage('分区ID不能为空'),
  body('color').optional().trim(),
  body('icon').optional().trim(),
];

export const updateFolderValidation = [
  body('name').optional().trim().notEmpty().withMessage('文件夹名称不能为空'),
  body('color').optional().trim(),
  body('icon').optional().trim(),
  body('reviewStatus').optional().isIn(['normal', 'paused', 'focused']).withMessage('复习状态无效'),
];

export const moveCardsValidation = [
  body('cardIds').isArray({ min: 1 }).withMessage('至少需要一张卡片'),
];

export const getFoldersValidation = [
  query('categoryId').optional().trim(),
];

// ============================================================
// Folder CRUD Operations
// ============================================================

/**
 * Get all folders for a category with statistics
 * GET /api/folders?categoryId=xxx
 */
export const getFolders = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId } = req.query;
  const userId = req.user!.id;

  const where: any = { userId };
  if (categoryId) {
    where.categoryId = categoryId;
  }

  // Get folders
  const folders = await prisma.cardFolder.findMany({
    where,
    include: {
      category: {
        select: { id: true, name: true, color: true },
      },
      _count: {
        select: { cards: true },
      },
    },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
  });

  // Get start of today (UTC)
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  // Calculate statistics for each folder
  const foldersWithStats = await Promise.all(
    folders.map(async (folder) => {
      const [dueNow, reviewedToday, newCards] = await Promise.all([
        // Due cards count
        prisma.knowledgeCard.count({
          where: {
            folderId: folder.id,
            OR: [
              { nextReviewAt: null },
              { nextReviewAt: { lte: new Date() } },
            ],
          },
        }),
        // Reviewed today count
        prisma.knowledgeCard.count({
          where: {
            folderId: folder.id,
            lastReviewedAt: { gte: todayStart },
          },
        }),
        // New cards count (never reviewed)
        prisma.knowledgeCard.count({
          where: {
            folderId: folder.id,
            reviewCount: 0,
          },
        }),
      ]);

      return {
        id: folder.id,
        name: folder.name,
        color: folder.color,
        icon: folder.icon,
        categoryId: folder.categoryId,
        category: folder.category,
        reviewStatus: folder.reviewStatus,
        order: folder.order,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
        stats: {
          total: folder._count.cards,
          dueNow,
          reviewedToday,
          newCards,
        },
      };
    })
  );

  sendSuccess(res, foldersWithStats);
});

/**
 * Get single folder with stats
 * GET /api/folders/:id
 */
export const getFolder = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;

  const folder = await prisma.cardFolder.findFirst({
    where: { id, userId },
    include: {
      category: {
        select: { id: true, name: true, color: true },
      },
      _count: {
        select: { cards: true },
      },
    },
  });

  if (!folder) {
    return sendError(res, '文件夹不存在', 404);
  }

  // Get start of today
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const [dueNow, reviewedToday, newCards] = await Promise.all([
    prisma.knowledgeCard.count({
      where: {
        folderId: folder.id,
        OR: [
          { nextReviewAt: null },
          { nextReviewAt: { lte: new Date() } },
        ],
      },
    }),
    prisma.knowledgeCard.count({
      where: {
        folderId: folder.id,
        lastReviewedAt: { gte: todayStart },
      },
    }),
    prisma.knowledgeCard.count({
      where: {
        folderId: folder.id,
        reviewCount: 0,
      },
    }),
  ]);

  sendSuccess(res, {
    id: folder.id,
    name: folder.name,
    color: folder.color,
    icon: folder.icon,
    categoryId: folder.categoryId,
    category: folder.category,
    reviewStatus: folder.reviewStatus,
    order: folder.order,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
    stats: {
      total: folder._count.cards,
      dueNow,
      reviewedToday,
      newCards,
    },
  });
});

/**
 * Create new folder
 * POST /api/folders
 */
export const createFolder = asyncHandler(async (req: Request, res: Response) => {
  const { name, categoryId, color, icon } = req.body;
  const userId = req.user!.id;

  // Verify category belongs to user
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
  });

  if (!category) {
    return sendError(res, '分区不存在', 404);
  }

  // Get max order in this category
  const maxOrder = await prisma.cardFolder.aggregate({
    where: { categoryId },
    _max: { order: true },
  });

  const folder = await prisma.cardFolder.create({
    data: {
      name,
      categoryId,
      userId,
      color: color || category.color,
      icon,
      order: (maxOrder._max.order ?? -1) + 1,
    },
    include: {
      category: {
        select: { id: true, name: true, color: true },
      },
    },
  });

  sendSuccess(res, {
    ...folder,
    stats: {
      total: 0,
      dueNow: 0,
      reviewedToday: 0,
      newCards: 0,
    },
  }, 201);
});

/**
 * Update folder
 * PUT /api/folders/:id
 */
export const updateFolder = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, color, icon, reviewStatus } = req.body;
  const userId = req.user!.id;

  const folder = await prisma.cardFolder.findFirst({
    where: { id, userId },
  });

  if (!folder) {
    return sendError(res, '文件夹不存在', 404);
  }

  const updated = await prisma.cardFolder.update({
    where: { id },
    data: {
      ...(name !== undefined && { name }),
      ...(color !== undefined && { color }),
      ...(icon !== undefined && { icon }),
      ...(reviewStatus !== undefined && { reviewStatus }),
      updatedAt: new Date(),
    },
    include: {
      category: {
        select: { id: true, name: true, color: true },
      },
      _count: {
        select: { cards: true },
      },
    },
  });

  sendSuccess(res, {
    ...updated,
    stats: {
      total: updated._count.cards,
    },
  });
});

/**
 * Delete folder (cards will be moved to no folder)
 * DELETE /api/folders/:id
 */
export const deleteFolder = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;

  const folder = await prisma.cardFolder.findFirst({
    where: { id, userId },
  });

  if (!folder) {
    return sendError(res, '文件夹不存在', 404);
  }

  // Move all cards to no folder (folderId = null)
  await prisma.knowledgeCard.updateMany({
    where: { folderId: id },
    data: { folderId: null },
  });

  // Delete the folder
  await prisma.cardFolder.delete({
    where: { id },
  });

  sendSuccess(res, { message: '文件夹已删除' });
});

/**
 * Move cards to a folder
 * POST /api/folders/:id/cards
 */
export const moveCardsToFolder = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { cardIds } = req.body;
  const userId = req.user!.id;

  // id can be 'none' to move cards out of any folder
  if (id !== 'none') {
    const folder = await prisma.cardFolder.findFirst({
      where: { id, userId },
    });

    if (!folder) {
      return sendError(res, '文件夹不存在', 404);
    }
  }

  // Verify all cards belong to user
  const cards = await prisma.knowledgeCard.findMany({
    where: {
      id: { in: cardIds },
      userId,
    },
  });

  if (cards.length !== cardIds.length) {
    return sendError(res, '部分卡片不存在或无权访问', 400);
  }

  // Move cards
  await prisma.knowledgeCard.updateMany({
    where: {
      id: { in: cardIds },
      userId,
    },
    data: {
      folderId: id === 'none' ? null : id,
    },
  });

  sendSuccess(res, { movedCount: cardIds.length });
});

/**
 * Reorder folders
 * PUT /api/folders/reorder
 */
export const reorderFolders = asyncHandler(async (req: Request, res: Response) => {
  const { folderIds } = req.body;
  const userId = req.user!.id;

  if (!Array.isArray(folderIds) || folderIds.length === 0) {
    return sendError(res, '文件夹ID列表不能为空', 400);
  }

  // Verify all folders belong to user
  const folders = await prisma.cardFolder.findMany({
    where: {
      id: { in: folderIds },
      userId,
    },
  });

  if (folders.length !== folderIds.length) {
    return sendError(res, '部分文件夹不存在或无权访问', 400);
  }

  // Update order for each folder
  await Promise.all(
    folderIds.map((id, index) =>
      prisma.cardFolder.update({
        where: { id },
        data: { order: index },
      })
    )
  );

  sendSuccess(res, { message: '排序已更新' });
});
