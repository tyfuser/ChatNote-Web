/**
 * Full-text Search Service
 * 
 * Provides search functionality for conversations and cards
 */

import { prisma } from '../config/database.js';
import type { Conversation, KnowledgeCard } from '@prisma/client';

export interface SearchOptions {
  userId: string;
  query: string;
  categoryId?: string;
  type?: 'conversation' | 'card' | 'all';
  page?: number;
  limit?: number;
}

export interface SearchResult {
  conversations: Array<Conversation & { matchCount: number }>;
  cards: Array<KnowledgeCard & { matchCount: number }>;
  totalConversations: number;
  totalCards: number;
}

/**
 * Search across conversations and cards
 */
export async function search(options: SearchOptions): Promise<SearchResult> {
  const {
    userId,
    query,
    categoryId,
    type = 'all',
    page = 1,
    limit = 20,
  } = options;
  
  const skip = (page - 1) * limit;
  const keywords = query.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  
  let conversations: Array<Conversation & { matchCount: number }> = [];
  let cards: Array<KnowledgeCard & { matchCount: number }> = [];
  let totalConversations = 0;
  let totalCards = 0;
  
  if (type === 'all' || type === 'conversation') {
    // Search conversations
    const convWhere = {
      userId,
      ...(categoryId && { categoryId }),
      OR: [
        { title: { contains: query, mode: 'insensitive' as const } },
        { note: { contains: query, mode: 'insensitive' as const } },
        {
          messages: {
            some: {
              content: { contains: query, mode: 'insensitive' as const },
            },
          },
        },
      ],
    };
    
    const [convResults, convCount] = await Promise.all([
      prisma.conversation.findMany({
        where: convWhere,
        include: {
          category: true,
          messages: {
            take: 3, // Include first few messages for context
          },
          _count: { select: { messages: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.conversation.count({ where: convWhere }),
    ]);
    
    // Calculate match count for ranking
    conversations = convResults.map(conv => {
      let matchCount = 0;
      const titleLower = conv.title.toLowerCase();
      const noteLower = (conv.note || '').toLowerCase();
      const messagesText = conv.messages.map(m => m.content.toLowerCase()).join(' ');
      
      for (const keyword of keywords) {
        if (titleLower.includes(keyword)) matchCount += 3; // Title matches weighted higher
        if (noteLower.includes(keyword)) matchCount += 2;
        if (messagesText.includes(keyword)) matchCount += 1;
      }
      
      return { ...conv, matchCount };
    }).sort((a, b) => b.matchCount - a.matchCount);
    
    totalConversations = convCount;
  }
  
  if (type === 'all' || type === 'card') {
    // Search cards
    const cardWhere = {
      userId,
      ...(categoryId && { categoryId }),
      OR: [
        { front: { contains: query, mode: 'insensitive' as const } },
        { back: { contains: query, mode: 'insensitive' as const } },
      ],
    };
    
    const [cardResults, cardCount] = await Promise.all([
      prisma.knowledgeCard.findMany({
        where: cardWhere,
        include: {
          category: true,
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.knowledgeCard.count({ where: cardWhere }),
    ]);
    
    // Calculate match count for ranking
    cards = cardResults.map(card => {
      let matchCount = 0;
      const frontLower = card.front.toLowerCase();
      const backLower = card.back.toLowerCase();
      
      for (const keyword of keywords) {
        if (frontLower.includes(keyword)) matchCount += 2; // Front matches weighted higher
        if (backLower.includes(keyword)) matchCount += 1;
      }
      
      return { ...card, matchCount };
    }).sort((a, b) => b.matchCount - a.matchCount);
    
    totalCards = cardCount;
  }
  
  return {
    conversations,
    cards,
    totalConversations,
    totalCards,
  };
}

/**
 * Get search suggestions based on user's content
 */
export async function getSearchSuggestions(
  userId: string,
  query: string,
  limit: number = 5
): Promise<string[]> {
  if (query.length < 2) return [];
  
  // Get unique titles and terms from conversations
  const conversations = await prisma.conversation.findMany({
    where: {
      userId,
      title: { startsWith: query, mode: 'insensitive' },
    },
    select: { title: true },
    take: limit,
    distinct: ['title'],
  });
  
  const suggestions = conversations.map(c => c.title);
  
  // Get category names if they match
  if (suggestions.length < limit) {
    const categories = await prisma.category.findMany({
      where: {
        userId,
        name: { startsWith: query, mode: 'insensitive' },
      },
      select: { name: true },
      take: limit - suggestions.length,
    });
    
    suggestions.push(...categories.map(c => c.name));
  }
  
  return [...new Set(suggestions)]; // Remove duplicates
}

/**
 * Get trending/popular search terms (placeholder for future analytics)
 */
export async function getTrendingSearches(_userId: string): Promise<string[]> {
  // This would typically come from search analytics
  // For now, return some common terms
  return [
    'React',
    'TypeScript',
    'API',
    'Database',
    'Authentication',
  ];
}
