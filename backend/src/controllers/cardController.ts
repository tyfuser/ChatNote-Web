/**
 * Card Controller
 * 
 * Handles knowledge card CRUD and review operations
 */

import { Request, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { saveReviewedCards, KnowledgeCardData } from '../services/noteGeneratorService.js';

// ============================================================
// Validation Rules
// ============================================================

export const createCardValidation = [
  body('front').trim().notEmpty().withMessage('正面内容不能为空'),
  body('back').trim().notEmpty().withMessage('背面内容不能为空'),
];

export const reviewCardValidation = [
  body('quality').isInt({ min: 0, max: 5 }).withMessage('评分必须在0-5之间'),
];

export const batchSaveValidation = [
  body('categoryId').notEmpty().withMessage('分区ID不能为空'),
  body('generatedNoteId').notEmpty().withMessage('笔记ID不能为空'),
  body('cards').isArray({ min: 1 }).withMessage('至少需要一张卡片'),
  body('cards.*.title').notEmpty().withMessage('卡片标题不能为空'),
  body('cards.*.content').notEmpty().withMessage('卡片内容不能为空'),
];

// ============================================================
// Basic CRUD Operations
// ============================================================

/**
 * Get all cards for user
 * GET /api/cards
 */
export const getCards = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId, page = 1, limit = 20 } = req.query;
  const userId = req.user!.id;

  const where: any = { userId };
  if (categoryId) {
    where.categoryId = categoryId;
  }

  const [cards, total] = await Promise.all([
    prisma.knowledgeCard.findMany({
      where,
      include: {
        category: true,
        tags: {
          include: { tag: true },
        },
      },
      orderBy: [
        { createdAt: 'desc' },
      ],
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.knowledgeCard.count({ where }),
  ]);

  // Format response
  const formattedCards = cards.map(card => ({
    id: card.id,
    front: card.front,
    back: card.back,
    title: card.front,
    content: card.back,
    categoryId: card.categoryId,
    categoryName: card.category?.name,
    categoryColor: card.category?.color,
    tags: card.tags.map(t => t.tag.name),
    conversationIds: card.conversationIds,
    generatedNoteId: card.generatedNoteId,
    isCustom: card.isCustom,
    order: card.order,
    reviewCount: card.reviewCount,
    nextReviewAt: card.nextReviewAt,
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
  }));

  sendSuccess(res, formattedCards, 200, {
    page: Number(page),
    limit: Number(limit),
    total,
    totalPages: Math.ceil(total / Number(limit)),
  });
});

/**
 * Get single card
 * GET /api/cards/:id
 */
export const getCard = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;

  const card = await prisma.knowledgeCard.findFirst({
    where: { id, userId },
    include: {
      category: true,
      tags: {
        include: { tag: true },
      },
    },
  });

  if (!card) {
    return sendError(res, '卡片不存在', 404);
  }

  sendSuccess(res, {
    id: card.id,
    front: card.front,
    back: card.back,
    title: card.front,
    content: card.back,
    categoryId: card.categoryId,
    categoryName: card.category?.name,
    tags: card.tags.map(t => t.tag.name),
    conversationIds: card.conversationIds,
    generatedNoteId: card.generatedNoteId,
    isCustom: card.isCustom,
    reviewCount: card.reviewCount,
    nextReviewAt: card.nextReviewAt,
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
  });
});

/**
 * Create new card
 * POST /api/cards
 */
export const createCard = asyncHandler(async (req: Request, res: Response) => {
  const { front, back, categoryId, tags } = req.body;
  const userId = req.user!.id;

  // Verify category if provided
  if (categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: categoryId, userId },
    });
    if (!category) {
      return sendError(res, '分区不存在', 404);
    }
  }

  const card = await prisma.knowledgeCard.create({
    data: {
      front,
      back,
      userId,
      categoryId,
      sourceType: 'manual',
      isCustom: true,
    },
  });

  // Add tags if provided
  if (tags && Array.isArray(tags)) {
    for (const tagName of tags) {
      let tag = await prisma.tag.findFirst({
        where: { name: tagName, userId },
      });

      if (!tag) {
        tag = await prisma.tag.create({
          data: { name: tagName, userId },
        });
      }

      await prisma.tagOnCard.create({
        data: { cardId: card.id, tagId: tag.id },
      });
    }
  }

  sendSuccess(res, card, 201);
});

/**
 * Update card
 * PUT /api/cards/:id
 */
export const updateCard = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { front, back, tags } = req.body;
  const userId = req.user!.id;

  const card = await prisma.knowledgeCard.findFirst({
    where: { id, userId },
  });

  if (!card) {
    return sendError(res, '卡片不存在', 404);
  }

  const updated = await prisma.knowledgeCard.update({
    where: { id },
    data: {
      front: front !== undefined ? front : card.front,
      back: back !== undefined ? back : card.back,
      updatedAt: new Date(),
    },
  });

  // Update tags if provided
  if (tags && Array.isArray(tags)) {
    await prisma.tagOnCard.deleteMany({
      where: { cardId: id },
    });

    for (const tagName of tags) {
      let tag = await prisma.tag.findFirst({
        where: { name: tagName, userId },
      });

      if (!tag) {
        tag = await prisma.tag.create({
          data: { name: tagName, userId },
        });
      }

      await prisma.tagOnCard.create({
        data: { cardId: id, tagId: tag.id },
      });
    }
  }

  sendSuccess(res, updated);
});

/**
 * Delete card
 * DELETE /api/cards/:id
 */
export const deleteCard = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;

  const card = await prisma.knowledgeCard.findFirst({
    where: { id, userId },
  });

  if (!card) {
    return sendError(res, '卡片不存在', 404);
  }

  await prisma.knowledgeCard.delete({
    where: { id },
  });

  sendSuccess(res, { message: '删除成功' });
});

// ============================================================
// Spaced Repetition / Review
// ============================================================

/**
 * Get due cards for review
 * GET /api/cards/due
 */
export const getDueCards = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId, limit = 20 } = req.query;
  const userId = req.user!.id;

  const where: any = {
    userId,
    OR: [
      { nextReviewAt: null },
      { nextReviewAt: { lte: new Date() } },
    ],
  };

  if (categoryId) {
    where.categoryId = categoryId;
  }

  const cards = await prisma.knowledgeCard.findMany({
    where,
    include: {
      category: true,
      tags: {
        include: { tag: true },
      },
    },
    orderBy: [
      { nextReviewAt: 'asc' },
      { createdAt: 'asc' },
    ],
    take: Number(limit),
  });

  const formattedCards = cards.map(card => ({
    id: card.id,
    front: card.front,
    back: card.back,
    categoryId: card.categoryId,
    categoryName: card.category?.name,
    tags: card.tags.map(t => t.tag.name),
    reviewCount: card.reviewCount,
  }));

  sendSuccess(res, formattedCards);
});

/**
 * Get review statistics
 * GET /api/cards/stats
 */
export const getReviewStats = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;

  const [total, dueNow, reviewed] = await Promise.all([
    prisma.knowledgeCard.count({ where: { userId } }),
    prisma.knowledgeCard.count({
      where: {
        userId,
        OR: [
          { nextReviewAt: null },
          { nextReviewAt: { lte: new Date() } },
        ],
      },
    }),
    prisma.knowledgeCard.count({
      where: {
        userId,
        reviewCount: { gt: 0 },
      },
    }),
  ]);

  sendSuccess(res, {
    total,
    dueNow,
    reviewed,
    new: total - reviewed,
  });
});

/**
 * Review a card (spaced repetition)
 * POST /api/cards/:id/review
 */
export const reviewCard = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { quality } = req.body; // 0-5 quality rating
  const userId = req.user!.id;

  const card = await prisma.knowledgeCard.findFirst({
    where: { id, userId },
  });

  if (!card) {
    return sendError(res, '卡片不存在', 404);
  }

  // SM-2 algorithm
  let { easeFactor, interval, reviewCount } = card;

  if (quality >= 3) {
    // Correct response
    if (reviewCount === 0) {
      interval = 1;
    } else if (reviewCount === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easeFactor);
    }

    easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    if (easeFactor < 1.3) easeFactor = 1.3;
    reviewCount++;
  } else {
    // Incorrect response - reset
    interval = 1;
    reviewCount = 0;
  }

  const nextReviewAt = new Date();
  nextReviewAt.setDate(nextReviewAt.getDate() + interval);

  const updated = await prisma.knowledgeCard.update({
    where: { id },
    data: {
      easeFactor,
      interval,
      reviewCount,
      nextReviewAt,
      lastReviewedAt: new Date(),
    },
  });

  sendSuccess(res, {
    id: updated.id,
    interval,
    nextReviewAt,
    reviewCount,
  });
});

/**
 * Generate cards from conversation (AI)
 * POST /api/cards/generate
 */
export const generateCards = asyncHandler(async (req: Request, res: Response) => {
  // This is a placeholder - actual implementation would use AI
  sendError(res, '请使用笔记生成功能来生成卡片', 400);
});

// ============================================================
// New: Batch Save for Generated Cards
// ============================================================

/**
 * Batch save reviewed cards from note generation
 * POST /api/cards/batch
 */
export const batchSave = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId, generatedNoteId, cards } = req.body;
  const userId = req.user!.id;

  // Verify category belongs to user
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
  });

  if (!category) {
    return sendError(res, '分区不存在', 404);
  }

  // Verify generated note belongs to user
  const note = await prisma.generatedNote.findFirst({
    where: { id: generatedNoteId, userId },
  });

  if (!note) {
    return sendError(res, '笔记不存在', 404);
  }

  // Format cards data
  const cardData: KnowledgeCardData[] = cards.map((card: any) => ({
    title: card.title,
    content: card.content,
    tags: card.tags || [],
    conversationIds: card.conversationIds || [],
  }));

  const result = await saveReviewedCards(userId, categoryId, generatedNoteId, cardData);

  if (!result.success) {
    return sendError(res, result.error || '保存失败', 500);
  }

  sendSuccess(res, { savedCount: result.savedCount }, 201);
});

/**
 * Get cards by category
 * GET /api/cards/category/:categoryId
 */
export const getCardsByCategory = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId } = req.params;
  const userId = req.user!.id;

  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
  });

  if (!category) {
    return sendError(res, '分区不存在', 404);
  }

  const cards = await prisma.knowledgeCard.findMany({
    where: { categoryId, userId },
    include: {
      tags: {
        include: { tag: true },
      },
    },
    orderBy: [
      { generatedNoteId: 'desc' },
      { order: 'asc' },
      { createdAt: 'desc' },
    ],
  });

  const formattedCards = cards.map(card => ({
    id: card.id,
    title: card.front,
    content: card.back,
    tags: card.tags.map(t => t.tag.name),
    conversationIds: card.conversationIds,
    generatedNoteId: card.generatedNoteId,
    isCustom: card.isCustom,
    order: card.order,
    createdAt: card.createdAt,
  }));

  sendSuccess(res, {
    cards: formattedCards,
    category: {
      id: category.id,
      name: category.name,
      color: category.color,
    },
  });
});

/**
 * Get cards by generated note
 * GET /api/cards/note/:noteId
 */
export const getCardsByNote = asyncHandler(async (req: Request, res: Response) => {
  const { noteId } = req.params;
  const userId = req.user!.id;

  const cards = await prisma.knowledgeCard.findMany({
    where: { generatedNoteId: noteId, userId },
    include: {
      tags: {
        include: { tag: true },
      },
    },
    orderBy: { order: 'asc' },
  });

  const formattedCards = cards.map(card => ({
    id: card.id,
    title: card.front,
    content: card.back,
    tags: card.tags.map(t => t.tag.name),
    conversationIds: card.conversationIds,
    isCustom: card.isCustom,
    order: card.order,
  }));

  sendSuccess(res, formattedCards);
});
