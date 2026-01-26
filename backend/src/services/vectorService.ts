/**
 * Vector Service for RAG (Retrieval Augmented Generation)
 * 
 * This service handles:
 * - Converting text to embeddings using OpenAI
 * - Storing embeddings in PostgreSQL with pgvector
 * - Semantic search for relevant content
 */

import OpenAI from 'openai';
import { prisma } from '../config/database.js';
import { config } from '../config/env.js';

const openai = config.openai.apiKey ? new OpenAI({ apiKey: config.openai.apiKey }) : null;

const EMBEDDING_MODEL = 'text-embedding-3-small';
const _EMBEDDING_DIMENSIONS = 1536; // Used for pgvector configuration
const CHUNK_SIZE = 1000; // characters per chunk
const CHUNK_OVERLAP = 200;

/**
 * Split text into overlapping chunks
 */
function chunkText(text: string): string[] {
  const chunks: string[] = [];
  let start = 0;
  
  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    chunks.push(text.slice(start, end));
    start += CHUNK_SIZE - CHUNK_OVERLAP;
  }
  
  return chunks;
}

/**
 * Generate embedding for a text using OpenAI
 */
export async function generateEmbedding(text: string): Promise<number[] | null> {
  if (!openai) {
    console.warn('[VectorService] OpenAI not configured, skipping embedding generation');
    return null;
  }
  
  try {
    const response = await openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: text.slice(0, 8000), // Limit input size
    });
    
    return response.data[0].embedding;
  } catch (error) {
    console.error('[VectorService] Failed to generate embedding:', error);
    return null;
  }
}

/**
 * Index a conversation for vector search
 */
export async function indexConversation(conversationId: string): Promise<void> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { messages: true },
  });
  
  if (!conversation) {
    throw new Error('Conversation not found');
  }
  
  // Combine all messages into text
  const fullText = conversation.messages
    .map(m => `${m.role}: ${m.content}`)
    .join('\n\n');
  
  // Split into chunks
  const chunks = chunkText(fullText);
  
  // Delete existing embeddings
  await prisma.conversationEmbedding.deleteMany({
    where: { conversationId },
  });
  
  // Generate and store embeddings for each chunk
  for (let i = 0; i < chunks.length; i++) {
    const embedding = await generateEmbedding(chunks[i]);
    
    if (embedding) {
      // Use raw query for vector type
      await prisma.$executeRaw`
        INSERT INTO "ConversationEmbedding" ("id", "conversationId", "chunkIndex", "chunkText", "embedding", "createdAt")
        VALUES (
          ${`emb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`},
          ${conversationId},
          ${i},
          ${chunks[i]},
          ${embedding}::vector,
          NOW()
        )
      `;
    }
  }
  
  console.log(`[VectorService] Indexed conversation ${conversationId} with ${chunks.length} chunks`);
}

/**
 * Index a knowledge card for vector search
 */
export async function indexCard(cardId: string): Promise<void> {
  const card = await prisma.knowledgeCard.findUnique({
    where: { id: cardId },
  });
  
  if (!card) {
    throw new Error('Card not found');
  }
  
  // Combine front and back
  const content = `Question: ${card.front}\n\nAnswer: ${card.back}`;
  const embedding = await generateEmbedding(content);
  
  // Delete existing embedding
  await prisma.cardEmbedding.deleteMany({
    where: { cardId },
  });
  
  if (embedding) {
    await prisma.$executeRaw`
      INSERT INTO "CardEmbedding" ("id", "cardId", "content", "embedding", "createdAt")
      VALUES (
        ${`cardemb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`},
        ${cardId},
        ${content},
        ${embedding}::vector,
        NOW()
      )
    `;
  }
  
  console.log(`[VectorService] Indexed card ${cardId}`);
}

/**
 * Search for similar content using vector similarity
 */
export interface SearchResult {
  conversationId: string;
  conversationTitle: string;
  chunkText: string;
  similarity: number;
}

export async function searchSimilarContent(
  query: string,
  userId: string,
  categoryIds: string[],
  limit: number = 5
): Promise<SearchResult[]> {
  const queryEmbedding = await generateEmbedding(query);
  
  if (!queryEmbedding) {
    // Fallback to simple text search if embeddings not available
    return searchByKeywords(query, userId, categoryIds, limit);
  }
  
  try {
    // Use pgvector's cosine similarity
    const results = await prisma.$queryRaw<SearchResult[]>`
      SELECT 
        c."id" as "conversationId",
        c."title" as "conversationTitle",
        ce."chunkText",
        1 - (ce."embedding" <=> ${queryEmbedding}::vector) as similarity
      FROM "ConversationEmbedding" ce
      JOIN "Conversation" c ON ce."conversationId" = c."id"
      WHERE c."userId" = ${userId}
        AND c."categoryId" = ANY(${categoryIds}::text[])
        AND ce."embedding" IS NOT NULL
      ORDER BY ce."embedding" <=> ${queryEmbedding}::vector
      LIMIT ${limit}
    `;
    
    return results;
  } catch (error) {
    console.error('[VectorService] Vector search failed:', error);
    // Fallback to keyword search
    return searchByKeywords(query, userId, categoryIds, limit);
  }
}

/**
 * Fallback keyword-based search
 */
async function searchByKeywords(
  query: string,
  userId: string,
  categoryIds: string[],
  limit: number
): Promise<SearchResult[]> {
  const keywords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  
  if (keywords.length === 0) {
    return [];
  }
  
  const conversations = await prisma.conversation.findMany({
    where: {
      userId,
      categoryId: { in: categoryIds },
    },
    include: {
      messages: true,
    },
    take: 50, // Get more conversations to search through
  });
  
  const results: SearchResult[] = [];
  
  for (const conv of conversations) {
    const fullText = conv.messages.map(m => m.content).join(' ').toLowerCase();
    
    // Simple relevance score based on keyword matches
    let matchCount = 0;
    for (const keyword of keywords) {
      if (fullText.includes(keyword)) {
        matchCount++;
      }
    }
    
    if (matchCount > 0) {
      // Find the most relevant message
      let bestMessage = conv.messages[0];
      let bestScore = 0;
      
      for (const msg of conv.messages) {
        const msgLower = msg.content.toLowerCase();
        let score = 0;
        for (const keyword of keywords) {
          if (msgLower.includes(keyword)) score++;
        }
        if (score > bestScore) {
          bestScore = score;
          bestMessage = msg;
        }
      }
      
      results.push({
        conversationId: conv.id,
        conversationTitle: conv.title,
        chunkText: bestMessage?.content.slice(0, 500) || '',
        similarity: matchCount / keywords.length,
      });
    }
  }
  
  // Sort by relevance and take top N
  return results
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
}

/**
 * Batch index all conversations for a user
 */
export async function reindexUserConversations(userId: string): Promise<number> {
  const conversations = await prisma.conversation.findMany({
    where: { userId },
    select: { id: true },
  });
  
  let indexed = 0;
  for (const conv of conversations) {
    try {
      await indexConversation(conv.id);
      indexed++;
    } catch (error) {
      console.error(`[VectorService] Failed to index conversation ${conv.id}:`, error);
    }
  }
  
  return indexed;
}

/**
 * Batch index all cards for a user
 */
export async function reindexUserCards(userId: string): Promise<number> {
  const cards = await prisma.knowledgeCard.findMany({
    where: { userId },
    select: { id: true },
  });
  
  let indexed = 0;
  for (const card of cards) {
    try {
      await indexCard(card.id);
      indexed++;
    } catch (error) {
      console.error(`[VectorService] Failed to index card ${card.id}:`, error);
    }
  }
  
  return indexed;
}
