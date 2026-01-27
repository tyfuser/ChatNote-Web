import { Request, Response } from 'express';
import { body, query } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError, sendPaginated } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { generateAndSaveNote, generateNoteStream } from '../services/noteGeneratorService.js';

// Validation rules
export const createGeneratedNoteValidation = [
  body('categoryId').notEmpty().withMessage('请选择分区'),
  body('categoryName').trim().notEmpty().withMessage('分区名称不能为空'),
  body('markdown').trim().notEmpty().withMessage('笔记内容不能为空'),
  body('conversationCount').isInt({ min: 0 }).withMessage('对话数量必须是非负整数'),
  body('provider').trim().notEmpty().withMessage('AI 提供商不能为空'),
  body('model').trim().notEmpty().withMessage('AI 模型不能为空'),
  body('externalId').optional().trim(),
];

export const getGeneratedNotesValidation = [
  query('categoryId').optional().trim(),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];

/**
 * Get all generated notes for current user
 * GET /api/notes/generated
 */
export const getGeneratedNotes = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId, page = 1, limit = 20 } = req.query;
  const userId = req.user!.id;
  
  const where: any = { userId };
  if (categoryId) {
    where.categoryId = categoryId;
  }
  
  const [notes, total] = await Promise.all([
    prisma.generatedNote.findMany({
      where,
      include: {
        category: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.generatedNote.count({ where }),
  ]);
  
  sendPaginated(res, notes, Number(page), Number(limit), total);
});

/**
 * Get single generated note
 * GET /api/notes/generated/:id
 */
export const getGeneratedNote = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  const note = await prisma.generatedNote.findFirst({
    where: { id, userId },
    include: {
      category: true,
    },
  });
  
  if (!note) {
    return sendError(res, '笔记不存在', 404);
  }
  
  sendSuccess(res, note);
});

/**
 * Get latest generated note for a category
 * GET /api/notes/generated/category/:categoryId
 */
export const getLatestNoteByCategory = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId } = req.params;
  const userId = req.user!.id;
  
  const note = await prisma.generatedNote.findFirst({
    where: { categoryId, userId },
    include: {
      category: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  
  if (!note) {
    return sendError(res, '该分区暂无生成的笔记', 404);
  }
  
  sendSuccess(res, note);
});

/**
 * Create or sync generated note
 * POST /api/notes/generated
 */
export const createGeneratedNote = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId, categoryName, markdown, conversationCount, provider, model, externalId } = req.body;
  const userId = req.user!.id;
  
  // Check if category belongs to user
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
  });
  
  if (!category) {
    return sendError(res, '分区不存在', 404);
  }
  
  // If externalId provided, check if note already exists
  if (externalId) {
    const existing = await prisma.generatedNote.findFirst({
      where: { externalId, userId },
    });
    
    if (existing) {
      // Update existing note
      const updated = await prisma.generatedNote.update({
        where: { id: existing.id },
        data: {
          categoryId,
          categoryName,
          markdown,
          conversationCount,
          provider,
          model,
        },
        include: {
          category: true,
        },
      });
      
      return sendSuccess(res, { ...updated, isNew: false });
    }
  }
  
  // Create new note
  const note = await prisma.generatedNote.create({
    data: {
      externalId,
      categoryId,
      categoryName,
      markdown,
      conversationCount,
      provider,
      model,
      userId,
    },
    include: {
      category: true,
    },
  });
  
  sendSuccess(res, { ...note, isNew: true }, 201);
});

/**
 * Update generated note
 * PUT /api/notes/generated/:id
 */
export const updateGeneratedNote = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { markdown, categoryName } = req.body;
  const userId = req.user!.id;
  
  const existing = await prisma.generatedNote.findFirst({
    where: { id, userId },
  });
  
  if (!existing) {
    return sendError(res, '笔记不存在', 404);
  }
  
  const note = await prisma.generatedNote.update({
    where: { id },
    data: {
      ...(markdown && { markdown }),
      ...(categoryName && { categoryName }),
    },
    include: {
      category: true,
    },
  });
  
  sendSuccess(res, note);
});

/**
 * Delete generated note
 * DELETE /api/notes/generated/:id
 */
export const deleteGeneratedNote = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  const existing = await prisma.generatedNote.findFirst({
    where: { id, userId },
  });
  
  if (!existing) {
    return sendError(res, '笔记不存在', 404);
  }
  
  await prisma.generatedNote.delete({ where: { id } });
  
  sendSuccess(res, { message: '笔记已删除' });
});

// Validation for generate note
export const generateNoteValidation = [
  body('categoryId').notEmpty().withMessage('请选择分区'),
  body('provider').optional().trim(),
  body('model').optional().trim(),
];

/**
 * Generate note for a category using AI
 * POST /api/notes/generate
 */
export const generateNote = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId, provider, model } = req.body;
  const userId = req.user!.id;
  
  // Check if category exists and belongs to user
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    include: {
      _count: {
        select: { conversations: true },
      },
    },
  });
  
  if (!category) {
    return sendError(res, '分区不存在', 404);
  }
  
  if (category._count.conversations === 0) {
    return sendError(res, '该分区内没有对话，无法生成笔记', 400);
  }
  
  // Generate and save note with optional AI config
  const aiConfig = (provider || model) ? { provider, model } : undefined;
  const result = await generateAndSaveNote(userId, categoryId, aiConfig);
  
  if (!result.success) {
    return sendError(res, result.error || '生成失败', 500);
  }
  
  // Return note with cards and conversations for review
  sendSuccess(res, {
    ...result.savedNote,
    cards: result.note?.cards || [],
    conversations: result.conversations || [],
  }, 201);
});

/**
 * Generate note for a category using AI with streaming
 * POST /api/notes/generate/stream
 */
export const generateNoteStreamController = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId, provider, model } = req.body;
  const userId = req.user!.id;
  
  // Check if category exists and belongs to user
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    include: {
      _count: {
        select: { conversations: true },
      },
    },
  });
  
  if (!category) {
    return sendError(res, '分区不存在', 404);
  }
  
  if (category._count.conversations === 0) {
    return sendError(res, '该分区内没有对话，无法生成笔记', 400);
  }
  
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  
  const aiConfig = (provider || model) ? { provider, model } : undefined;
  
  try {
    // Stream generation events
    for await (const event of generateNoteStream(userId, categoryId, aiConfig)) {
      const data = JSON.stringify(event);
      res.write(`data: ${data}\n\n`);
      
      // Flush to ensure immediate delivery
      if (typeof (res as any).flush === 'function') {
        (res as any).flush();
      }
    }
  } catch (error) {
    console.error('[NoteController] Streaming error:', error);
    const errorEvent = {
      type: 'error',
      error: error instanceof Error ? error.message : '生成失败',
    };
    res.write(`data: ${JSON.stringify(errorEvent)}\n\n`);
  }
  
  res.end();
});
