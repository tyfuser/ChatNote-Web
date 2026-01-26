import { Request, Response } from 'express';
import { query } from 'express-validator';
import { search, getSearchSuggestions } from '../services/searchService.js';
import { exportAsJSON, exportAsMarkdown, getExportStats } from '../services/exportService.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

// Validation rules
export const searchValidation = [
  query('q').trim().notEmpty().withMessage('搜索关键词不能为空'),
];

/**
 * Search conversations and cards
 * GET /api/search
 */
export const searchContent = asyncHandler(async (req: Request, res: Response) => {
  const q = req.query.q as string;
  const categoryId = req.query.categoryId as string | undefined;
  const type = req.query.type as 'conversation' | 'card' | 'all' | undefined;
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  
  const results = await search({
    userId: req.user!.id,
    query: q,
    categoryId,
    type,
    page,
    limit,
  });
  
  sendSuccess(res, results);
});

/**
 * Get search suggestions
 * GET /api/search/suggestions
 */
export const getSuggestions = asyncHandler(async (req: Request, res: Response) => {
  const q = req.query.q as string;
  
  if (!q || q.length < 2) {
    return sendSuccess(res, []);
  }
  
  const suggestions = await getSearchSuggestions(req.user!.id, q);
  sendSuccess(res, suggestions);
});

/**
 * Export user data
 * GET /api/export
 */
export const exportData = asyncHandler(async (req: Request, res: Response) => {
  const format = (req.query.format as 'json' | 'markdown') || 'json';
  const categoryId = req.query.categoryId as string | undefined;
  const includeCards = req.query.includeCards !== 'false';
  
  if (format === 'markdown') {
    const markdown = await exportAsMarkdown({
      userId: req.user!.id,
      format: 'markdown',
      categoryId,
      includeCards,
    });
    
    res.setHeader('Content-Type', 'text/markdown');
    res.setHeader('Content-Disposition', `attachment; filename="chatnote-export-${Date.now()}.md"`);
    res.send(markdown);
  } else {
    const data = await exportAsJSON({
      userId: req.user!.id,
      format: 'json',
      categoryId,
      includeCards,
    });
    
    sendSuccess(res, data);
  }
});

/**
 * Get export statistics
 * GET /api/export/stats
 */
export const getStats = asyncHandler(async (req: Request, res: Response) => {
  const stats = await getExportStats(req.user!.id);
  sendSuccess(res, stats);
});

/**
 * Get user statistics for dashboard
 * GET /api/stats
 */
export const getUserStats = asyncHandler(async (req: Request, res: Response) => {
  const { prisma } = await import('../config/database.js');
  
  const userId = req.user!.id;
  
  // Get counts
  const [
    conversationCount,
    cardCount,
    categoryCount,
    shareCount,
    dueCardCount,
    recentConversations,
  ] = await Promise.all([
    prisma.conversation.count({ where: { userId } }),
    prisma.knowledgeCard.count({ where: { userId } }),
    prisma.category.count({ where: { userId } }),
    prisma.share.count({ where: { userId } }),
    prisma.knowledgeCard.count({
      where: {
        userId,
        OR: [
          { nextReviewAt: null },
          { nextReviewAt: { lte: new Date() } },
        ],
      },
    }),
    prisma.conversation.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 7,
      select: {
        createdAt: true,
      },
    }),
  ]);
  
  // Calculate activity data (conversations per day for last 7 days)
  const activityData = Array(7).fill(0);
  const today = new Date();
  
  for (const conv of recentConversations) {
    const daysAgo = Math.floor(
      (today.getTime() - conv.createdAt.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (daysAgo < 7) {
      activityData[6 - daysAgo]++;
    }
  }
  
  sendSuccess(res, {
    conversations: conversationCount,
    cards: cardCount,
    categories: categoryCount,
    shares: shareCount,
    dueCards: dueCardCount,
    activityData,
  });
});
