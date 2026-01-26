/**
 * Export Service
 * 
 * Handles exporting user data in various formats
 */

import { prisma } from '../config/database.js';

export interface ExportOptions {
  userId: string;
  format: 'json' | 'markdown';
  categoryId?: string;
  includeCards?: boolean;
}

export interface ExportData {
  exportedAt: string;
  user: {
    name: string;
    email: string;
  };
  categories: Array<{
    name: string;
    color: string;
    conversationCount: number;
    cardCount: number;
  }>;
  conversations: Array<{
    title: string;
    platform: string;
    category?: string;
    note?: string;
    createdAt: string;
    messages: Array<{
      role: string;
      content: string;
      timestamp: string;
    }>;
  }>;
  cards?: Array<{
    front: string;
    back: string;
    category?: string;
    reviewCount: number;
    createdAt: string;
  }>;
}

/**
 * Export user data as JSON
 */
export async function exportAsJSON(options: ExportOptions): Promise<ExportData> {
  const { userId, categoryId, includeCards = true } = options;
  
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true },
  });
  
  if (!user) {
    throw new Error('User not found');
  }
  
  const categories = await prisma.category.findMany({
    where: { userId },
    include: {
      _count: {
        select: {
          conversations: true,
          cards: true,
        },
      },
    },
  });
  
  const conversationWhere = {
    userId,
    ...(categoryId && { categoryId }),
  };
  
  const conversations = await prisma.conversation.findMany({
    where: conversationWhere,
    include: {
      category: { select: { name: true } },
      messages: {
        orderBy: { timestamp: 'asc' as const },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  
  let cards: Array<{
    front: string;
    back: string;
    category?: string;
    reviewCount: number;
    createdAt: string;
  }> | undefined;
  
  if (includeCards) {
    const cardResults = await prisma.knowledgeCard.findMany({
      where: {
        userId,
        ...(categoryId && { categoryId }),
      },
      include: {
        category: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    
    cards = cardResults.map(card => ({
      front: card.front,
      back: card.back,
      category: card.category?.name,
      reviewCount: card.reviewCount,
      createdAt: card.createdAt.toISOString(),
    }));
  }
  
  return {
    exportedAt: new Date().toISOString(),
    user: {
      name: user.name,
      email: user.email,
    },
    categories: categories.map(cat => ({
      name: cat.name,
      color: cat.color,
      conversationCount: cat._count.conversations,
      cardCount: cat._count.cards,
    })),
    conversations: conversations.map(conv => ({
      title: conv.title,
      platform: conv.platform,
      category: conv.category?.name,
      note: conv.note || undefined,
      createdAt: conv.createdAt.toISOString(),
      messages: conv.messages.map(msg => ({
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp.toISOString(),
      })),
    })),
    cards,
  };
}

/**
 * Export user data as Markdown
 */
export async function exportAsMarkdown(options: ExportOptions): Promise<string> {
  const data = await exportAsJSON(options);
  
  let md = `# ChatNote Export\n\n`;
  md += `Exported at: ${new Date(data.exportedAt).toLocaleString()}\n\n`;
  md += `User: ${data.user.name} (${data.user.email})\n\n`;
  
  md += `---\n\n`;
  md += `## Categories\n\n`;
  
  for (const cat of data.categories) {
    md += `- **${cat.name}** - ${cat.conversationCount} conversations, ${cat.cardCount} cards\n`;
  }
  
  md += `\n---\n\n`;
  md += `## Conversations\n\n`;
  
  for (const conv of data.conversations) {
    md += `### ${conv.title}\n\n`;
    md += `- Platform: ${conv.platform}\n`;
    if (conv.category) md += `- Category: ${conv.category}\n`;
    md += `- Created: ${new Date(conv.createdAt).toLocaleString()}\n`;
    if (conv.note) md += `- Note: ${conv.note}\n`;
    md += `\n`;
    
    for (const msg of conv.messages) {
      const roleLabel = msg.role === 'user' ? '**User**' : '**AI**';
      md += `${roleLabel}:\n\n${msg.content}\n\n`;
    }
    
    md += `---\n\n`;
  }
  
  if (data.cards && data.cards.length > 0) {
    md += `## Knowledge Cards\n\n`;
    
    for (const card of data.cards) {
      md += `### Card\n\n`;
      md += `**Q:** ${card.front}\n\n`;
      md += `**A:** ${card.back}\n\n`;
      if (card.category) md += `Category: ${card.category}\n`;
      md += `Reviews: ${card.reviewCount}\n`;
      md += `\n---\n\n`;
    }
  }
  
  return md;
}

/**
 * Get export statistics
 */
export async function getExportStats(userId: string) {
  const [conversationCount, cardCount, categoryCount] = await Promise.all([
    prisma.conversation.count({ where: { userId } }),
    prisma.knowledgeCard.count({ where: { userId } }),
    prisma.category.count({ where: { userId } }),
  ]);
  
  return {
    conversations: conversationCount,
    cards: cardCount,
    categories: categoryCount,
  };
}
