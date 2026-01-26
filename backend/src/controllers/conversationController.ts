import { Request, Response } from 'express';
import { body, param, query } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError, sendPaginated } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

// Validation rules
export const createConversationValidation = [
  body('title').trim().notEmpty().withMessage('请输入对话标题'),
  body('platform').trim().notEmpty().withMessage('请指定平台'),
  body('messages').isArray().withMessage('消息必须是数组'),
];

export const updateConversationValidation = [
  param('id').notEmpty().withMessage('对话ID不能为空'),
];

/**
 * Get all conversations for current user
 * GET /api/conversations
 */
export const getConversations = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const categoryId = req.query.categoryId as string | undefined;
  const platform = req.query.platform as string | undefined;
  const search = req.query.search as string | undefined;
  const includeMessages = req.query.includeMessages === 'true';
  const uncategorized = req.query.uncategorized === 'true';
  
  const where = {
    userId: req.user!.id,
    ...(categoryId && { categoryId }),
    ...(uncategorized && { categoryId: null }),
    ...(platform && { platform }),
    ...(search && {
      OR: [
        { title: { contains: search, mode: 'insensitive' as const } },
        { note: { contains: search, mode: 'insensitive' as const } },
      ],
    }),
  };
  
  const [conversations, total] = await Promise.all([
    prisma.conversation.findMany({
      where,
      include: {
        category: {
          select: { id: true, name: true, color: true },
        },
        _count: {
          select: { messages: true },
        },
        // Optionally include full messages
        ...(includeMessages && {
          messages: {
            orderBy: { timestamp: 'asc' as const },
          },
        }),
      },
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.conversation.count({ where }),
  ]);
  
  sendPaginated(res, conversations, page, limit, total);
});

/**
 * Get single conversation with messages
 * GET /api/conversations/:id
 */
export const getConversation = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  const conversation = await prisma.conversation.findFirst({
    where: {
      id,
      userId: req.user!.id,
    },
    include: {
      category: true,
      messages: {
        orderBy: { timestamp: 'asc' },
      },
      tags: {
        include: { tag: true },
      },
    },
  });
  
  if (!conversation) {
    return sendError(res, '对话不存在', 404);
  }
  
  sendSuccess(res, conversation);
});

/**
 * Create new conversation
 * POST /api/conversations
 */
export const createConversation = asyncHandler(async (req: Request, res: Response) => {
  const { externalId, platform, title, note, categoryId, messages } = req.body;
  
  // Check if conversation with same externalId exists
  if (externalId) {
    const existing = await prisma.conversation.findFirst({
      where: {
        userId: req.user!.id,
        externalId,
      },
    });
    
    if (existing) {
      return sendError(res, '该对话已存在', 409);
    }
  }
  
  const conversation = await prisma.conversation.create({
    data: {
      externalId,
      platform,
      title,
      note,
      categoryId,
      userId: req.user!.id,
      messages: {
        create: messages?.map((msg: { role: string; content: string; parts?: unknown; timestamp?: number }) => ({
          role: msg.role,
          content: msg.content,
          parts: msg.parts,
          timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date(),
        })) || [],
      },
    },
    include: {
      messages: true,
      category: true,
    },
  });
  
  sendSuccess(res, conversation, 201);
});

/**
 * Update conversation
 * PUT /api/conversations/:id
 */
export const updateConversation = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { title, note, categoryId } = req.body;
  
  // Check ownership
  const existing = await prisma.conversation.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '对话不存在', 404);
  }
  
  const conversation = await prisma.conversation.update({
    where: { id },
    data: {
      ...(title && { title }),
      ...(note !== undefined && { note }),
      ...(categoryId !== undefined && { categoryId: categoryId || null }),
    },
    include: {
      category: true,
      messages: true,
    },
  });
  
  sendSuccess(res, conversation);
});

/**
 * Delete conversation
 * DELETE /api/conversations/:id
 */
export const deleteConversation = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  // Check ownership
  const existing = await prisma.conversation.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '对话不存在', 404);
  }
  
  await prisma.conversation.delete({ where: { id } });
  
  sendSuccess(res, { message: '对话已删除' });
});

/**
 * Batch sync conversations from browser extension
 * POST /api/conversations/sync
 */
export const syncConversations = asyncHandler(async (req: Request, res: Response) => {
  const { conversations } = req.body;
  
  if (!Array.isArray(conversations)) {
    return sendError(res, '对话数据格式错误', 400);
  }
  
  const results = {
    created: 0,
    updated: 0,
    errors: [] as string[],
  };
  
  for (const conv of conversations) {
    try {
      const existing = await prisma.conversation.findFirst({
        where: {
          userId: req.user!.id,
          externalId: conv.id,
        },
      });
      
      if (existing) {
        // Update if newer
        if (conv.updatedAt > existing.updatedAt.getTime()) {
          await prisma.conversation.update({
            where: { id: existing.id },
            data: {
              title: conv.title,
              note: conv.note,
              categoryId: conv.categoryId || null,
              messages: {
                deleteMany: {},
                create: conv.messages?.map((msg: { role: string; content?: string; parts?: unknown; timestamp?: number }) => ({
                  role: msg.role,
                  content: msg.content || (msg.parts as Array<{ type: string; content?: string }>)?.map(p => p.content).join('\n') || '',
                  parts: msg.parts,
                  timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date(),
                })) || [],
              },
              syncedAt: new Date(),
            },
          });
          results.updated++;
        }
      } else {
        // Create new
        await prisma.conversation.create({
          data: {
            externalId: conv.id,
            platform: conv.platform,
            title: conv.title,
            note: conv.note,
            categoryId: conv.categoryId || null,
            userId: req.user!.id,
            syncedAt: new Date(),
            messages: {
              create: conv.messages?.map((msg: { role: string; content?: string; parts?: unknown; timestamp?: number }) => ({
                role: msg.role,
                content: msg.content || (msg.parts as Array<{ type: string; content?: string }>)?.map(p => p.content).join('\n') || '',
                parts: msg.parts,
                timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date(),
              })) || [],
            },
          },
        });
        results.created++;
      }
    } catch (err) {
      results.errors.push(`Failed to sync conversation: ${conv.id}`);
    }
  }
  
  // Update user's last sync time
  await prisma.user.update({
    where: { id: req.user!.id },
    data: { lastSyncAt: new Date() },
  });
  
  sendSuccess(res, results);
});

/**
 * Get conversations for download to extension
 * GET /api/conversations/download
 */
export const downloadConversations = asyncHandler(async (req: Request, res: Response) => {
  const since = req.query.since ? new Date(req.query.since as string) : undefined;
  
  const conversations = await prisma.conversation.findMany({
    where: {
      userId: req.user!.id,
      ...(since && { updatedAt: { gt: since } }),
    },
    include: {
      messages: {
        orderBy: { timestamp: 'asc' },
      },
      category: {
        select: { id: true, name: true, color: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });
  
  sendSuccess(res, conversations);
});

// ============================================================
// Conversation Editing API (for mindmap preparation)
// ============================================================

/**
 * Set conversation as meaningful/not meaningful
 * PATCH /api/conversations/:id/meaningful
 */
export const setMeaningful = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { meaningful } = req.body;
  
  if (typeof meaningful !== 'boolean') {
    return sendError(res, 'meaningful 必须是布尔值', 400);
  }
  
  // Check ownership
  const existing = await prisma.conversation.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '对话不存在', 404);
  }
  
  const conversation = await prisma.conversation.update({
    where: { id },
    data: { isMeaningful: meaningful },
  });
  
  sendSuccess(res, conversation);
});

/**
 * Set/update conversation annotation
 * PUT /api/conversations/:id/annotation
 */
export const setAnnotation = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { annotation } = req.body;
  
  // Check ownership
  const existing = await prisma.conversation.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!existing) {
    return sendError(res, '对话不存在', 404);
  }
  
  const conversation = await prisma.conversation.update({
    where: { id },
    data: { annotation: annotation || null },
  });
  
  sendSuccess(res, conversation);
});

/**
 * Update a message in a conversation
 * PUT /api/conversations/:id/messages/:messageId
 */
export const updateMessage = asyncHandler(async (req: Request, res: Response) => {
  const { id, messageId } = req.params;
  const { content } = req.body;
  
  if (!content || typeof content !== 'string') {
    return sendError(res, '消息内容不能为空', 400);
  }
  
  // Check conversation ownership
  const conversation = await prisma.conversation.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!conversation) {
    return sendError(res, '对话不存在', 404);
  }
  
  // Check message belongs to conversation
  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId: id },
  });
  
  if (!message) {
    return sendError(res, '消息不存在', 404);
  }
  
  const updatedMessage = await prisma.message.update({
    where: { id: messageId },
    data: { content },
  });
  
  sendSuccess(res, updatedMessage);
});

/**
 * Delete a message from a conversation
 * DELETE /api/conversations/:id/messages/:messageId
 */
export const deleteMessage = asyncHandler(async (req: Request, res: Response) => {
  const { id, messageId } = req.params;
  
  // Check conversation ownership
  const conversation = await prisma.conversation.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!conversation) {
    return sendError(res, '对话不存在', 404);
  }
  
  // Check message belongs to conversation
  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId: id },
  });
  
  if (!message) {
    return sendError(res, '消息不存在', 404);
  }
  
  await prisma.message.delete({ where: { id: messageId } });
  
  sendSuccess(res, { message: '消息已删除' });
});

/**
 * Set message as excluded/included
 * PATCH /api/conversations/:id/messages/:messageId/excluded
 */
export const setMessageExcluded = asyncHandler(async (req: Request, res: Response) => {
  const { id, messageId } = req.params;
  const { excluded } = req.body;
  
  if (typeof excluded !== 'boolean') {
    return sendError(res, 'excluded 必须是布尔值', 400);
  }
  
  // Check conversation ownership
  const conversation = await prisma.conversation.findFirst({
    where: { id, userId: req.user!.id },
  });
  
  if (!conversation) {
    return sendError(res, '对话不存在', 404);
  }
  
  // Check message belongs to conversation
  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId: id },
  });
  
  if (!message) {
    return sendError(res, '消息不存在', 404);
  }
  
  const updatedMessage = await prisma.message.update({
    where: { id: messageId },
    data: { isExcluded: excluded },
  });
  
  sendSuccess(res, updatedMessage);
});
