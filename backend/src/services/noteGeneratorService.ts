/**
 * Note Generator Service
 * 
 * Generates structured notes and knowledge cards from conversation content using AI
 */

import { prisma } from '../config/database.js';
import { callAI, getAIOptions } from './aiProviderService.js';

// ============================================================
// Prompt Template
// ============================================================

const STRUCTURED_NOTE_PROMPT = `你是一个专业的知识整理助手。你的任务是分析用户提供的所有 AI 对话内容，生成两部分内容：
1. 结构化的思维导图笔记（Markdown格式）
2. 知识卡片列表（JSON格式）

**重要：你必须同时生成思维导图和知识卡片，两部分都是必需的，缺一不可！**

## 第一部分：思维导图笔记

使用 Markdown 标题层级来组织知识结构：

- 使用 # 表示主题（分区名称）
- 使用 ## 表示一级分类（按知识领域划分）
- 使用 ### 表示二级分类（具体主题）
- 使用 #### 表示知识点标题
- 使用 - 表示详细解释内容

格式规范：
1. 标题节点（#、##、###）文字要简洁，控制在 15 字以内
2. 每个知识点必须有两层结构：先用 #### 写总结性标题，再用 - 写详细解释
3. 不使用代码块、不使用引号
4. 确保覆盖所有对话中的核心知识点

## 第二部分：知识卡片（必须生成！）

**这部分是必须的！你必须在 ===CARDS=== 标记后输出知识卡片 JSON 数组。**

每张卡片包含：
- title: 卡片标题（简短，10字以内）
- content: 详细内容（50-150字的解释）
- tags: 标签数组（2-4个关键词）
- conversationIds: 关联的对话ID数组（从输入中获取）

## 输出格式

请严格按以下格式输出，使用 ===MINDMAP=== 和 ===CARDS=== 分隔：

===MINDMAP===
# 主题名称

## 一级分类
### 二级分类
#### 知识点标题
- 详细解释内容

===CARDS===
[
  {
    "title": "概念名称",
    "content": "这是对概念的详细解释，包含核心要点和应用场景。",
    "tags": ["标签1", "标签2"],
    "conversationIds": ["conv_id_1", "conv_id_2"]
  }
]

**绝对要求：**
1. 你必须输出 ===CARDS=== 标记及其后的 JSON 数组，这是强制性的
2. 必须覆盖所有提供的对话内容
3. 每个重要知识点生成一张卡片（至少生成 3 张卡片）
4. conversationIds 必须使用输入中提供的真实对话ID
5. JSON 必须是有效格式，不要省略或截断`;

// ============================================================
// Types
// ============================================================

export interface KnowledgeCardData {
  title: string;
  content: string;
  tags: string[];
  conversationIds: string[];
}

export interface GenerateNoteResult {
  success: boolean;
  note?: {
    markdown: string;
    cards: KnowledgeCardData[];
    conversationCount: number;
    provider: string;
    model: string;
  };
  conversations?: Array<{
    id: string;
    title: string;
    messages: Array<{
      role: string;
      content: string;
    }>;
  }>;
  error?: string;
}

export interface GenerateNoteAIConfig {
  provider?: string;
  model?: string;
}

// ============================================================
// Note Generation
// ============================================================

/**
 * Format conversations into text for AI processing with IDs
 * Includes user annotations if available
 */
function formatConversationsToText(conversations: any[]): string {
  let text = '';
  
  for (const conv of conversations) {
    text += `\n\n===== 对话 [ID: ${conv.id}]: ${conv.title || '未命名'} =====\n`;
    
    // Include user annotation if available
    if (conv.annotation) {
      text += `[用户注释]: ${conv.annotation}\n`;
    }
    
    for (const msg of conv.messages || []) {
      const role = msg.role === 'user' ? '用户' : 'AI';
      text += `\n[${role}]:\n${msg.content}\n`;
    }
  }
  
  return text.trim();
}

/**
 * Estimate token count for conversations
 */
function estimateTokenCount(conversations: any[]): number {
  let charCount = 0;
  
  for (const conv of conversations) {
    charCount += (conv.title || '').length;
    for (const msg of conv.messages || []) {
      charCount += (msg.content || '').length;
    }
  }
  
  return Math.ceil(charCount / 2.5);
}

/**
 * Parse cards JSON with fallback for truncated responses
 */
function parseCardsJSON(jsonStr: string): KnowledgeCardData[] {
  // First try direct parsing
  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    console.log('[NoteGenerator] Direct JSON parse failed, attempting to repair...');
  }
  
  // Try to extract complete card objects using regex
  const cards: KnowledgeCardData[] = [];
  // Match complete card objects: { "title": "...", "content": "...", "tags": [...], "conversationIds": [...] }
  const cardPattern = /\{\s*"title"\s*:\s*"([^"]+)"\s*,\s*"content"\s*:\s*"([^"]+)"\s*,\s*"tags"\s*:\s*\[([^\]]*)\]\s*,\s*"conversationIds"\s*:\s*\[([^\]]*)\]\s*\}/g;
  
  let match;
  while ((match = cardPattern.exec(jsonStr)) !== null) {
    try {
      const title = match[1];
      const content = match[2];
      const tagsStr = match[3];
      const convIdsStr = match[4];
      
      // Parse tags array
      const tags = tagsStr
        .split(',')
        .map(t => t.trim().replace(/^"/, '').replace(/"$/, ''))
        .filter(t => t);
      
      // Parse conversationIds array
      const conversationIds = convIdsStr
        .split(',')
        .map(id => id.trim().replace(/^"/, '').replace(/"$/, ''))
        .filter(id => id);
      
      cards.push({ title, content, tags, conversationIds });
    } catch (parseErr) {
      console.error('[NoteGenerator] Failed to parse card match:', parseErr);
    }
  }
  
  console.log('[NoteGenerator] Recovered', cards.length, 'cards from truncated JSON');
  return cards;
}

/**
 * Parse AI response to extract markdown and cards
 */
function parseAIResponse(response: string): { markdown: string; cards: KnowledgeCardData[] } {
  let markdown = '';
  let cards: KnowledgeCardData[] = [];
  
  console.log('[NoteGenerator] Parsing AI response, length:', response.length);
  // Log preview of response to debug what AI is returning
  console.log('[NoteGenerator] Response preview (last 500 chars):', response.slice(-500));
  
  // Try to split by markers
  const mindmapMatch = response.match(/===MINDMAP===\s*([\s\S]*?)(?:===CARDS===|$)/i);
  const cardsMatch = response.match(/===CARDS===\s*([\s\S]*?)$/i);
  
  console.log('[NoteGenerator] Found MINDMAP marker:', !!mindmapMatch);
  console.log('[NoteGenerator] Found CARDS marker:', !!cardsMatch);
  
  if (mindmapMatch) {
    markdown = mindmapMatch[1].trim();
  } else {
    // If no markers, try to find JSON array and use the rest as markdown
    const jsonMatch = response.match(/\[\s*\{[\s\S]*\}\s*\]/);
    if (jsonMatch) {
      markdown = response.substring(0, jsonMatch.index).trim();
    } else {
      markdown = response.trim();
    }
  }
  
  if (cardsMatch) {
    try {
      // Extract JSON array - use greedy match to get full array
      const jsonStr = cardsMatch[1].trim();
      const jsonMatch = jsonStr.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        console.log('[NoteGenerator] Parsing cards JSON, length:', jsonMatch[0].length);
        cards = parseCardsJSON(jsonMatch[0]);
        console.log('[NoteGenerator] Parsed cards count:', cards.length);
      }
    } catch (e) {
      console.error('[NoteGenerator] Failed to parse cards JSON:', e);
      console.error('[NoteGenerator] JSON string preview:', cardsMatch[1].substring(0, 500));
    }
  } else {
    // Try to find JSON array anywhere in response (greedy match)
    try {
      const jsonMatch = response.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (jsonMatch) {
        console.log('[NoteGenerator] Found JSON array in response, length:', jsonMatch[0].length);
        cards = parseCardsJSON(jsonMatch[0]);
        console.log('[NoteGenerator] Parsed cards count:', cards.length);
      }
    } catch (e) {
      console.error('[NoteGenerator] Failed to parse cards JSON from response:', e);
    }
  }
  
  // Normalize and validate cards
  const originalCount = cards.length;
  cards = cards
    .map(card => ({
      title: card.title || '',
      content: card.content || '',
      tags: Array.isArray(card.tags) ? card.tags : [],
      conversationIds: Array.isArray(card.conversationIds) ? card.conversationIds : 
                       (card.conversationIds ? [card.conversationIds] : []),
    }))
    .filter(card => card.title && card.content);
  
  console.log('[NoteGenerator] Valid cards after filtering:', cards.length, '/', originalCount);
  
  return { markdown, cards };
}

/**
 * Generate structured note and knowledge cards for a category
 */
export async function generateNote(
  userId: string,
  categoryId: string,
  aiConfig?: GenerateNoteAIConfig
): Promise<GenerateNoteResult> {
  try {
    // Get category
    const category = await prisma.category.findFirst({
      where: { id: categoryId, userId },
    });

    if (!category) {
      return { success: false, error: '分区不存在' };
    }

    // Get ALL meaningful conversations in category (filter out isMeaningful: false)
    const allConversations = await prisma.conversation.findMany({
      where: { 
        categoryId, 
        userId,
        isMeaningful: true, // Only include meaningful conversations
      },
      include: {
        messages: {
          where: {
            isExcluded: false, // Only include non-excluded messages
          },
          orderBy: { timestamp: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' }, // Process in chronological order
    });

    // Filter out conversations that have no messages after exclusion filter
    const conversations = allConversations.filter(c => c.messages.length > 0);

    console.log(`[NoteGenerator] Found ${conversations.length} meaningful conversations (${allConversations.length - conversations.length} empty after filtering) in category ${category.name}`);

    if (conversations.length === 0) {
      return { success: false, error: '该分区内没有对话' };
    }

    // Check content size
    const estimatedTokens = estimateTokenCount(conversations);
    if (estimatedTokens > 100000) {
      return {
        success: false,
        error: `对话内容过多（约 ${estimatedTokens} tokens），请减少对话数量后重试`,
      };
    }

    // Get AI options (user settings or system fallback)
    const aiOptions = await getAIOptions(userId, {
      provider: aiConfig?.provider,
      model: aiConfig?.model,
    });

    // Build prompt with conversation IDs
    const conversationText = formatConversationsToText(conversations);
    const conversationIdList = conversations.map(c => `- ${c.id}: ${c.title || '未命名'}`).join('\n');
    
    const fullPrompt = `## 分区名称
${category.name}

## 对话ID列表（共 ${conversations.length} 个对话，必须全部覆盖）
${conversationIdList}

## 对话内容（共 ${conversations.length} 个对话）
${conversationText}

---
**重要要求（必须遵守）：**
1. 请根据以上【所有 ${conversations.length} 个对话】的内容，生成结构化笔记和知识卡片
2. 主题使用「${category.name}」
3. 思维导图必须覆盖每个对话中的核心知识点
4. **必须输出 ===CARDS=== 标记和知识卡片 JSON 数组，这是强制要求**
5. 知识卡片的 conversationIds 必须使用上面提供的真实对话ID
6. 确保不遗漏任何对话的内容
7. **至少生成 3 张知识卡片**`;

    // Call AI with larger token limit for comprehensive output (increased to prevent truncation)
    console.log('[NoteGenerator] Calling AI with provider:', aiOptions.provider, 'model:', aiOptions.model);
    const response = await callAI(aiOptions, STRUCTURED_NOTE_PROMPT, fullPrompt, 12000);
    console.log('[NoteGenerator] AI response received, length:', response.length);
    
    // Parse response
    const { markdown, cards } = parseAIResponse(response);
    console.log('[NoteGenerator] Parsed result - markdown length:', markdown.length, ', cards count:', cards.length);

    // Format conversations for frontend
    const formattedConversations = conversations.map(conv => ({
      id: conv.id,
      title: conv.title || '未命名对话',
      messages: conv.messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
    }));

    return {
      success: true,
      note: {
        markdown,
        cards,
        conversationCount: conversations.length,
        provider: aiOptions.provider,
        model: aiOptions.model,
      },
      conversations: formattedConversations,
    };
  } catch (error) {
    console.error('[NoteGenerator] Generation failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '生成失败，请重试',
    };
  }
}

/**
 * Generate and save note for a category (without cards - cards saved separately after review)
 */
export async function generateAndSaveNote(
  userId: string,
  categoryId: string,
  aiConfig?: GenerateNoteAIConfig
): Promise<GenerateNoteResult & { savedNote?: any }> {
  const result = await generateNote(userId, categoryId, aiConfig);

  if (!result.success || !result.note) {
    return result;
  }

  // Get category name for storage
  const category = await prisma.category.findFirst({
    where: { id: categoryId },
  });

  if (!category) {
    return { success: false, error: '分区不存在' };
  }

  // Save note to database (cards will be saved separately after user review)
  const savedNote = await prisma.generatedNote.create({
    data: {
      categoryId,
      categoryName: category.name,
      markdown: result.note.markdown,
      conversationCount: result.note.conversationCount,
      provider: result.note.provider,
      model: result.note.model,
      userId,
    },
    include: {
      category: true,
    },
  });

  return {
    ...result,
    savedNote,
  };
}

/**
 * Save reviewed cards to database
 */
export async function saveReviewedCards(
  userId: string,
  categoryId: string,
  generatedNoteId: string,
  cards: KnowledgeCardData[]
): Promise<{ success: boolean; savedCount: number; error?: string }> {
  try {
    const createdCards = await prisma.$transaction(
      cards.map((card, index) =>
        prisma.knowledgeCard.create({
          data: {
            userId,
            categoryId,
            generatedNoteId,
            front: card.title,
            back: card.content,
            conversationIds: card.conversationIds,
            sourceType: 'generated',
            order: index,
            isCustom: false,
          },
        })
      )
    );

    // Create tags for each card
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const savedCard = createdCards[i];
      
      for (const tagName of card.tags) {
        // Find or create tag (tags are global, not per-user)
        let tag = await prisma.tag.findFirst({
          where: { name: tagName },
        });
        
        if (!tag) {
          tag = await prisma.tag.create({
            data: { name: tagName },
          });
        }
        
        // Link tag to card
        await prisma.tagOnCard.create({
          data: {
            cardId: savedCard.id,
            tagId: tag.id,
          },
        });
      }
    }

    return { success: true, savedCount: createdCards.length };
  } catch (error) {
    console.error('[NoteGenerator] Failed to save cards:', error);
    return {
      success: false,
      savedCount: 0,
      error: error instanceof Error ? error.message : '保存卡片失败',
    };
  }
}
