import { Request, Response } from 'express';
import { body, param } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

// Validation rules
export const createCategoryValidation = [
  body('name').trim().notEmpty().withMessage('请输入分区名称'),
  body('color').trim().notEmpty().withMessage('请选择分区颜色'),
];

export const updateCategoryValidation = [
  param('id').notEmpty().withMessage('分区ID不能为空'),
  body('name').optional().trim().notEmpty().withMessage('分区名称不能为空'),
  body('color').optional().trim().notEmpty().withMessage('分区颜色不能为空'),
];

/**
 * Get all categories for current user
 * GET /api/categories
 */
export const getCategories = asyncHandler(async (req: Request, res: Response) => {
  const categories = await prisma.category.findMany({
    where: { userId: req.user!.id },
    include: {
      _count: {
        select: {
          conversations: true,
          cards: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  
  sendSuccess(res, categories);
});

/**
 * Get single category
 * GET /api/categories/:id
 */
export const getCategory = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  const category = await prisma.category.findFirst({
    where: {
      id,
      userId: req.user!.id,
    },
    include: {
      _count: {
        select: {
          conversations: true,
          cards: true,
        },
      },
    },
  });
  
  if (!category) {
    return sendError(res, '分区不存在', 404);
  }
  
  sendSuccess(res, category);
});

/**
 * Create new category
 * POST /api/categories
 */
export const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const { name, color, description, icon } = req.body;
  
  const category = await prisma.category.create({
    data: {
      name,
      color,
      description,
      icon,
      userId: req.user!.id,
    },
  });
  
  sendSuccess(res, category, 201);
});

/**
 * Update category
 * PUT /api/categories/:id
 */
export const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, color, description, icon } = req.body;
  
  // Check ownership
  const existing = await prisma.category.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '分区不存在', 404);
  }
  
  const category = await prisma.category.update({
    where: { id },
    data: {
      ...(name && { name }),
      ...(color && { color }),
      ...(description !== undefined && { description }),
      ...(icon !== undefined && { icon }),
    },
  });
  
  sendSuccess(res, category);
});

/**
 * Delete category
 * DELETE /api/categories/:id
 */
export const deleteCategory = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  // Check ownership
  const existing = await prisma.category.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '分区不存在', 404);
  }
  
  // Delete category (conversations will have categoryId set to null due to onDelete: SetNull)
  await prisma.category.delete({ where: { id } });
  
  sendSuccess(res, { message: '分区已删除' });
});

/**
 * Sync category from browser extension
 * POST /api/categories/sync
 * 
 * This endpoint handles upsert logic - finds by name or externalId, 
 * creates if not exists, returns existing if found
 */
export const syncCategoryValidation = [
  body('name').trim().notEmpty().withMessage('请输入分区名称'),
  body('color').trim().notEmpty().withMessage('请选择分区颜色'),
  body('externalId').optional().trim(),
];

export const syncCategory = asyncHandler(async (req: Request, res: Response) => {
  const { name, color, externalId } = req.body;
  const userId = req.user!.id;
  
  // First try to find by externalId if provided
  let category = null;
  
  if (externalId) {
    category = await prisma.category.findFirst({
      where: { userId, externalId },
      include: {
        _count: {
          select: {
            conversations: true,
            cards: true,
          },
        },
      },
    });
  }
  
  // If not found by externalId, try to find by name
  if (!category) {
    category = await prisma.category.findFirst({
      where: { userId, name },
      include: {
        _count: {
          select: {
            conversations: true,
            cards: true,
          },
        },
      },
    });
  }
  
  // If found, update externalId if needed and return
  if (category) {
    if (externalId && category.externalId !== externalId) {
      category = await prisma.category.update({
        where: { id: category.id },
        data: { externalId },
        include: {
          _count: {
            select: {
              conversations: true,
              cards: true,
            },
          },
        },
      });
    }
    return sendSuccess(res, { ...category, isNew: false });
  }
  
  // Create new category
  category = await prisma.category.create({
    data: {
      name,
      color,
      externalId,
      userId,
    },
    include: {
      _count: {
        select: {
          conversations: true,
          cards: true,
        },
      },
    },
  });
  
  sendSuccess(res, { ...category, isNew: true }, 201);
});
