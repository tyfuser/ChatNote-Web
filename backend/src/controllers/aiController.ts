import { Request, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { callAIWithHistory, callAIWithHistoryStream, callAI, getAIOptions } from '../services/aiProviderService.js';

// Validation rules
export const chatValidation = [
  body('message').trim().notEmpty().withMessage('请输入问题'),
  body('categoryIds').isArray().withMessage('请选择知识分区'),
];

export const createSessionValidation = [
  body('categoryIds').isArray({ min: 1 }).withMessage('请至少选择一个分区'),
];

interface Reference {
  conversationId: string;
  conversationTitle: string;
  messageId?: string;
  snippet: string;
  relevance: number;
}

/**
 * Extract keywords from query (supports Chinese)
 * Splits by spaces, punctuation, and extracts individual Chinese characters/phrases
 */
function extractKeywords(query: string): string[] {
  const queryLower = query.toLowerCase();
  
  // Split by spaces and common punctuation
  const words = queryLower.split(/[\s,，。！？!?、；;：:""''""]+/).filter(w => w.length > 0);
  
  // For Chinese text, also extract 2-4 character phrases
  const chineseChars = queryLower.match(/[\u4e00-\u9fa5]+/g) || [];
  const chinesePhrases: string[] = [];
  
  for (const chars of chineseChars) {
    // Add the whole phrase
    if (chars.length >= 2) {
      chinesePhrases.push(chars);
    }
    // Also add 2-character substrings for better matching
    for (let i = 0; i < chars.length - 1; i++) {
      chinesePhrases.push(chars.slice(i, i + 2));
    }
  }
  
  // Combine and deduplicate
  const allKeywords = [...words, ...chinesePhrases].filter(w => w.length >= 2);
  return [...new Set(allKeywords)];
}

/**
 * Calculate text similarity (supports Chinese)
 */
function calculateRelevance(query: string, text: string): number {
  const keywords = extractKeywords(query);
  if (keywords.length === 0) return 0;
  
  const textLower = text.toLowerCase();
  
  let matchCount = 0;
  for (const keyword of keywords) {
    if (textLower.includes(keyword)) {
      matchCount++;
    }
  }
  
  return matchCount / keywords.length;
}

/**
 * Search relevant content from user's notes
 */
async function searchRelevantContent(
  userId: string,
  categoryIds: string[],
  query: string,
  limit: number = 5
): Promise<Reference[]> {
  // Get conversations in selected categories
  const conversations = await prisma.conversation.findMany({
    where: {
      userId,
      categoryId: { in: categoryIds },
    },
    include: {
      messages: true,
    },
    orderBy: { updatedAt: 'desc' },
  });
  
  if (conversations.length === 0) {
    return [];
  }
  
  const references: Reference[] = [];
  
  for (const conv of conversations) {
    // Combine all messages for relevance calculation
    const fullText = conv.messages.map(m => m.content).join('\n');
    const relevance = calculateRelevance(query, fullText);
    
    // Find most relevant message (or first assistant message)
    let bestMessage = conv.messages.find(m => m.role === 'assistant') || conv.messages[0];
    let bestRelevance = 0;
    
    for (const msg of conv.messages) {
      const msgRelevance = calculateRelevance(query, msg.content);
      if (msgRelevance > bestRelevance) {
        bestRelevance = msgRelevance;
        bestMessage = msg;
      }
    }
    
    references.push({
      conversationId: conv.id,
      conversationTitle: conv.title,
      messageId: bestMessage?.id,
      snippet: bestMessage?.content.slice(0, 500) || '',
      relevance,
    });
  }
  
  // Sort by relevance
  references.sort((a, b) => b.relevance - a.relevance);
  
  // If we have good matches, return them
  const goodMatches = references.filter(r => r.relevance > 0.1);
  if (goodMatches.length > 0) {
    return goodMatches.slice(0, limit);
  }
  
  // For generic queries (like "summarize", "总结"), return recent conversations
  // This ensures the AI always has context to work with
  return references.slice(0, Math.min(limit, 3));
}

/**
 * Create new AI chat session
 * POST /api/ai/sessions
 */
export const createSession = asyncHandler(async (req: Request, res: Response) => {
  const { categoryIds, title } = req.body;
  
  // Verify categories belong to user
  const categories = await prisma.category.findMany({
    where: {
      id: { in: categoryIds },
      userId: req.user!.id,
    },
  });
  
  if (categories.length !== categoryIds.length) {
    return sendError(res, '部分分区不存在或无权访问', 400);
  }
  
  const session = await prisma.aIChatSession.create({
    data: {
      userId: req.user!.id,
      categoryIds,
      title: title || null,
    },
  });
  
  sendSuccess(res, session, 201);
});

/**
 * Get user's chat sessions
 * GET /api/ai/sessions
 */
export const getSessions = asyncHandler(async (req: Request, res: Response) => {
  const sessions = await prisma.aIChatSession.findMany({
    where: { userId: req.user!.id },
    include: {
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
    orderBy: { updatedAt: 'desc' },
  });
  
  sendSuccess(res, sessions);
});

/**
 * Get all sessions for a category
 * GET /api/ai/sessions/category/:categoryId
 */
export const getSessionsByCategory = asyncHandler(async (req: Request, res: Response) => {
  const { categoryId } = req.params;
  const userId = req.user!.id;
  
  // Verify category belongs to user
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
  });
  
  if (!category) {
    return sendError(res, '分区不存在', 404);
  }
  
  // Find all sessions for this category
  const sessions = await prisma.aIChatSession.findMany({
    where: {
      userId,
      categoryIds: { has: categoryId },
    },
    include: {
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1, // Only get the last message for preview
      },
    },
    orderBy: { updatedAt: 'desc' },
  });
  
  // Format sessions with preview text
  const formattedSessions = sessions.map(session => ({
    id: session.id,
    title: session.title,
    categoryIds: session.categoryIds,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    // Use title, or first message content as preview, or default text
    preview: session.title || 
      session.messages[0]?.content?.slice(0, 50) || 
      '新对话',
    messageCount: session.messages.length > 0 ? undefined : 0, // Will be set properly below
  }));
  
  sendSuccess(res, {
    sessions: formattedSessions,
    category,
  });
});

/**
 * Update session (title, etc.)
 * PATCH /api/ai/sessions/:id
 */
export const updateSession = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { title } = req.body;
  
  const session = await prisma.aIChatSession.findFirst({
    where: {
      id,
      userId: req.user!.id,
    },
  });
  
  if (!session) {
    return sendError(res, '会话不存在', 404);
  }
  
  const updatedSession = await prisma.aIChatSession.update({
    where: { id },
    data: { 
      title: title !== undefined ? title : session.title,
      updatedAt: new Date(),
    },
  });
  
  sendSuccess(res, updatedSession);
});

/**
 * Clear session messages (keep session)
 * POST /api/ai/sessions/:id/clear
 */
export const clearSession = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  const session = await prisma.aIChatSession.findFirst({
    where: {
      id,
      userId: req.user!.id,
    },
  });
  
  if (!session) {
    return sendError(res, '会话不存在', 404);
  }
  
  // Delete all messages in this session
  await prisma.aIChatMessage.deleteMany({
    where: { sessionId: id },
  });
  
  // Update session timestamp
  await prisma.aIChatSession.update({
    where: { id },
    data: { updatedAt: new Date() },
  });
  
  sendSuccess(res, { message: '对话已清空' });
});

/**
 * Get session messages
 * GET /api/ai/sessions/:id
 */
export const getSessionMessages = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  const session = await prisma.aIChatSession.findFirst({
    where: {
      id,
      userId: req.user!.id,
    },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  
  if (!session) {
    return sendError(res, '会话不存在', 404);
  }
  
  sendSuccess(res, session);
});

/**
 * Chat with AI assistant
 * POST /api/ai/sessions/:id/chat
 */
export const chat = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { message, provider, model } = req.body;
  
  // Get session
  const session = await prisma.aIChatSession.findFirst({
    where: {
      id,
      userId: req.user!.id,
    },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
        take: 10, // Last 10 messages for context
      },
    },
  });
  
  if (!session) {
    return sendError(res, '会话不存在', 404);
  }
  
  // Search relevant content from user's notes
  const references = await searchRelevantContent(
    req.user!.id,
    session.categoryIds,
    message
  );
  
  // Save user message
  await prisma.aIChatMessage.create({
    data: {
      sessionId: id,
      role: 'user',
      content: message,
    },
  });
  
  // Build context from references
  const contextParts = references.map((ref, i) => 
    `[来源${i + 1}: ${ref.conversationTitle}]\n${ref.snippet}`
  );
  const context = contextParts.join('\n\n---\n\n');
  
  // Build conversation history
  const history = session.messages.map(m => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  }));
  
  let aiResponse: string;
  
  // Build system prompt
  const systemPrompt = `你是一个智能知识助手，帮助用户基于他们的笔记回答问题。

规则：
1. 只根据提供的笔记内容回答问题
2. 如果笔记中没有相关信息，诚实地说明
3. 回答时要标注引用来源，使用格式 [来源N]
4. 保持回答简洁准确

用户的相关笔记内容：
${context || '暂无相关笔记'}`;

  try {
    // Get AI options (user settings or system fallback)
    const aiOptions = await getAIOptions(req.user!.id, { provider, model });
    
    aiResponse = await callAIWithHistory(
      aiOptions,
      systemPrompt,
      history,
      message,
      1000
    );
  } catch (error) {
    console.error('AI API error:', error);
    aiResponse = error instanceof Error 
      ? `抱歉，AI 服务出错：${error.message}`
      : '抱歉，AI服务暂时不可用，请稍后再试。';
  }
  
  // Save AI response with references
  const aiMessage = await prisma.aIChatMessage.create({
    data: {
      sessionId: id,
      role: 'assistant',
      content: aiResponse,
      references: references.map(r => ({
        conversationId: r.conversationId,
        conversationTitle: r.conversationTitle,
        snippet: r.snippet,
      })),
    },
  });
  
  // Update session timestamp
  await prisma.aIChatSession.update({
    where: { id },
    data: { updatedAt: new Date() },
  });
  
  sendSuccess(res, {
    message: aiMessage,
    references: references.map(r => ({
      conversationId: r.conversationId,
      conversationTitle: r.conversationTitle,
      snippet: r.snippet.slice(0, 200) + (r.snippet.length > 200 ? '...' : ''),
    })),
  });
});

/**
 * Chat with AI assistant using streaming (SSE)
 * POST /api/ai/sessions/:id/chat/stream
 */
export const chatStream = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { message, provider, model } = req.body;
  
  // Get session
  const session = await prisma.aIChatSession.findFirst({
    where: {
      id,
      userId: req.user!.id,
    },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
        take: 10, // Last 10 messages for context
      },
    },
  });
  
  if (!session) {
    res.status(404).json({ success: false, error: '会话不存在' });
    return;
  }
  
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
  res.flushHeaders();
  
  // Search relevant content from user's notes
  const references = await searchRelevantContent(
    req.user!.id,
    session.categoryIds,
    message
  );
  
  // Save user message
  await prisma.aIChatMessage.create({
    data: {
      sessionId: id,
      role: 'user',
      content: message,
    },
  });
  
  // Build context from references
  const contextParts = references.map((ref, i) => 
    `[来源${i + 1}: ${ref.conversationTitle}]\n${ref.snippet}`
  );
  const context = contextParts.join('\n\n---\n\n');
  
  // Build conversation history
  const history = session.messages.map(m => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  }));
  
  // Build system prompt
  const systemPrompt = `你是一个智能知识助手，帮助用户基于他们的笔记回答问题。

规则：
1. 只根据提供的笔记内容回答问题
2. 如果笔记中没有相关信息，诚实地说明
3. 回答时要标注引用来源，使用格式 [来源N]
4. 保持回答简洁准确

用户的相关笔记内容：
${context || '暂无相关笔记'}`;

  let fullResponse = '';
  
  try {
    // Get AI options (user settings or system fallback)
    const aiOptions = await getAIOptions(req.user!.id, { provider, model });
    
    // Send references first
    res.write(`data: ${JSON.stringify({ 
      type: 'references', 
      references: references.map(r => ({
        conversationId: r.conversationId,
        conversationTitle: r.conversationTitle,
        snippet: r.snippet.slice(0, 200) + (r.snippet.length > 200 ? '...' : ''),
      }))
    })}\n\n`);
    
    // Stream AI response
    for await (const chunk of callAIWithHistoryStream(
      aiOptions,
      systemPrompt,
      history,
      message,
      1000
    )) {
      fullResponse += chunk;
      res.write(`data: ${JSON.stringify({ type: 'content', content: chunk })}\n\n`);
    }
    
    // Save complete AI response
    const aiMessage = await prisma.aIChatMessage.create({
      data: {
        sessionId: id,
        role: 'assistant',
        content: fullResponse,
        references: references.map(r => ({
          conversationId: r.conversationId,
          conversationTitle: r.conversationTitle,
          snippet: r.snippet,
        })),
      },
    });
    
    // Update session timestamp
    await prisma.aIChatSession.update({
      where: { id },
      data: { updatedAt: new Date() },
    });
    
    // Send completion event with message ID
    res.write(`data: ${JSON.stringify({ type: 'done', messageId: aiMessage.id })}\n\n`);
    
  } catch (error) {
    console.error('AI API streaming error:', error);
    const errorMessage = error instanceof Error 
      ? `抱歉，AI 服务出错：${error.message}`
      : '抱歉，AI服务暂时不可用，请稍后再试。';
    
    res.write(`data: ${JSON.stringify({ type: 'error', error: errorMessage })}\n\n`);
    
    // Save error response
    await prisma.aIChatMessage.create({
      data: {
        sessionId: id,
        role: 'assistant',
        content: errorMessage,
        references: [],
      },
    });
  }
  
  res.end();
});

/**
 * Delete chat session
 * DELETE /api/ai/sessions/:id
 */
export const deleteSession = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  const session = await prisma.aIChatSession.findFirst({
    where: {
      id,
      userId: req.user!.id,
    },
  });
  
  if (!session) {
    return sendError(res, '会话不存在', 404);
  }
  
  await prisma.aIChatSession.delete({ where: { id } });
  
  sendSuccess(res, { message: '会话已删除' });
});

/**
 * Quick question without session (single turn)
 * POST /api/ai/ask
 */
export const quickAsk = asyncHandler(async (req: Request, res: Response) => {
  const { message, categoryIds, provider, model } = req.body;
  
  if (!categoryIds || categoryIds.length === 0) {
    return sendError(res, '请选择知识分区', 400);
  }
  
  // Search relevant content
  const references = await searchRelevantContent(
    req.user!.id,
    categoryIds,
    message
  );
  
  const contextParts = references.map((ref, i) => 
    `[来源${i + 1}: ${ref.conversationTitle}]\n${ref.snippet}`
  );
  const context = contextParts.join('\n\n---\n\n');
  
  let aiResponse: string;
  
  const systemPrompt = `你是一个智能知识助手。根据用户的笔记内容回答问题，回答时标注引用来源 [来源N]。

用户笔记：
${context || '暂无相关笔记'}`;

  try {
    // Get AI options (user settings or system fallback)
    const aiOptions = await getAIOptions(req.user!.id, { provider, model });
    
    aiResponse = await callAI(aiOptions, systemPrompt, message, 1000);
  } catch (error) {
    console.error('AI API error:', error);
    aiResponse = error instanceof Error 
      ? `抱歉，AI 服务出错：${error.message}`
      : '抱歉，AI服务暂时不可用。';
  }
  
  sendSuccess(res, {
    answer: aiResponse,
    references: references.map(r => ({
      conversationId: r.conversationId,
      conversationTitle: r.conversationTitle,
      snippet: r.snippet.slice(0, 200) + (r.snippet.length > 200 ? '...' : ''),
    })),
  });
});
