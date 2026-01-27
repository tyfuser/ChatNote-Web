/**
 * Note Generator Service
 * 
 * Generates structured notes and knowledge cards from conversation content using AI
 */

import { prisma } from '../config/database.js';
import { callAI, callAIStream, getAIOptions, AICallOptions } from './aiProviderService.js';

// ============================================================
// Prompt Templates (Split generation for better truncation handling)
// ============================================================

// Step 1: Generate mindmap only
const MINDMAP_PROMPT = `你是一个专业的知识整理助手。请分析用户提供的所有 AI 对话内容，生成结构化的思维导图笔记（Markdown格式）。

## 思维导图格式要求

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
4. 确保覆盖所有对话中的核心知识点，不遗漏任何重要信息

**直接输出 Markdown 内容，不要添加任何标记或说明。**`;

// Step 2: Generate cards based on mindmap and conversations
const CARDS_PROMPT = `你是一个专业的知识整理助手。请根据提供的思维导图内容和对话信息，生成知识卡片。

## 知识卡片格式

每张卡片包含：
- title: 卡片标题（简短，10字以内）
- content: 详细内容（50-150字的解释）
- tags: 标签数组（2-4个关键词）
- conversationIds: 关联的对话ID数组（必须使用真实对话ID）

## 输出要求

**直接输出 JSON 数组，不要添加任何标记、说明或代码块包裹。**

示例格式：
[
  {
    "title": "概念名称",
    "content": "这是对概念的详细解释，包含核心要点和应用场景。",
    "tags": ["标签1", "标签2"],
    "conversationIds": ["conv_id_1"]
  }
]

**要求：**
1. 每个重要知识点生成一张卡片（至少生成 3 张卡片）
2. conversationIds 必须使用输入中提供的真实对话ID
3. JSON 必须是有效格式，确保完整输出`;

// Continuation prompt when output is truncated
const CONTINUE_PROMPT = `你之前的回答被截断了。请从截断处继续输出。

上一次输出的最后部分：
"""
{LAST_CONTENT}
"""

请直接继续输出剩余内容，不要重复已有内容。如果是 JSON 数组，请确保正确闭合。`;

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
 * Check if a response appears to be truncated
 */
function isResponseTruncated(response: string, expectedType: 'mindmap' | 'cards' | 'combined'): boolean {
  const trimmed = response.trim();
  
  if (expectedType === 'cards') {
    // For cards, check if JSON array is complete
    if (!trimmed.startsWith('[')) return true;
    if (!trimmed.endsWith(']')) return true;
    
    // Try to parse - if it fails, it's likely truncated
    try {
      JSON.parse(trimmed);
      return false;
    } catch {
      return true;
    }
  }
  
  if (expectedType === 'mindmap') {
    // For mindmap, check if it ends mid-sentence or mid-word
    // If it ends with an incomplete bullet point or heading
    if (trimmed.endsWith('-') || trimmed.endsWith('#')) return true;
    if (/[a-zA-Z\u4e00-\u9fa5]$/.test(trimmed) && !trimmed.endsWith('\n')) {
      // Ends with a character but no newline - might be truncated
      // Check if the last line is very short (incomplete)
      const lastLine = trimmed.split('\n').pop() || '';
      if (lastLine.length < 10 && !lastLine.startsWith('#') && !lastLine.startsWith('-')) {
        return true;
      }
    }
    return false;
  }
  
  // For combined response
  if (!response.includes('===CARDS===')) return true;
  
  // Check if JSON array is complete
  const cardsMatch = response.match(/===CARDS===\s*([\s\S]*)/);
  if (cardsMatch) {
    const jsonPart = cardsMatch[1].trim();
    if (jsonPart.startsWith('[') && !jsonPart.endsWith(']')) return true;
    try {
      const jsonMatch = jsonPart.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        JSON.parse(jsonMatch[0]);
      }
    } catch {
      return true;
    }
  }
  
  return false;
}

/**
 * Continue generating if response was truncated
 */
async function continueGeneration(
  options: import('./aiProviderService.js').AICallOptions,
  partialResponse: string,
  maxTokens: number = 4000
): Promise<string> {
  const lastContent = partialResponse.slice(-500);
  const continuePrompt = CONTINUE_PROMPT.replace('{LAST_CONTENT}', lastContent);
  
  console.log('[NoteGenerator] Response truncated, continuing generation...');
  const continuation = await callAI(options, '继续输出', continuePrompt, maxTokens);
  
  // Find overlap and merge
  let mergedResponse = partialResponse;
  
  // Try to find where the continuation should start
  // Look for common substring at the boundary
  for (let i = Math.min(100, continuation.length); i >= 10; i--) {
    const startOfContinuation = continuation.substring(0, i);
    const overlapIndex = partialResponse.lastIndexOf(startOfContinuation);
    if (overlapIndex > partialResponse.length - 200) {
      // Found overlap, merge from there
      mergedResponse = partialResponse.substring(0, overlapIndex) + continuation;
      console.log('[NoteGenerator] Found overlap at position', overlapIndex);
      break;
    }
  }
  
  // If no overlap found, just append
  if (mergedResponse === partialResponse) {
    mergedResponse = partialResponse + continuation;
  }
  
  return mergedResponse;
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
 * Generate structured note and knowledge cards for a category
 * Uses split generation (mindmap first, then cards) to avoid truncation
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
    
    console.log('[NoteGenerator] Using split generation (mindmap + cards separately)');
    console.log('[NoteGenerator] Provider:', aiOptions.provider, 'Model:', aiOptions.model);

    // ============================================================
    // Step 1: Generate mindmap
    // ============================================================
    const mindmapPrompt = `## 分区名称
${category.name}

## 对话内容（共 ${conversations.length} 个对话）
${conversationText}

---
**要求：**
1. 请根据以上【所有 ${conversations.length} 个对话】的内容，生成结构化思维导图
2. 主题使用「${category.name}」
3. 必须覆盖每个对话中的核心知识点
4. 确保不遗漏任何对话的内容`;

    console.log('[NoteGenerator] Step 1: Generating mindmap...');
    let mindmapResponse = await callAI(aiOptions, MINDMAP_PROMPT, mindmapPrompt, 6000);
    console.log('[NoteGenerator] Mindmap response length:', mindmapResponse.length);
    
    // Check for truncation and continue if needed
    if (isResponseTruncated(mindmapResponse, 'mindmap')) {
      console.log('[NoteGenerator] Mindmap appears truncated, continuing...');
      mindmapResponse = await continueGeneration(aiOptions, mindmapResponse, 4000);
      console.log('[NoteGenerator] Continued mindmap length:', mindmapResponse.length);
    }

    // ============================================================
    // Step 2: Generate cards based on mindmap
    // ============================================================
    const cardsPrompt = `## 对话ID列表（必须使用这些真实ID）
${conversationIdList}

## 思维导图内容
${mindmapResponse}

---
**要求：**
1. 根据思维导图中的知识点，生成知识卡片
2. 每个重要知识点生成一张卡片（至少 3 张卡片）
3. conversationIds 必须使用上面提供的真实对话ID
4. 直接输出 JSON 数组，不要添加任何包裹`;

    console.log('[NoteGenerator] Step 2: Generating cards...');
    let cardsResponse = await callAI(aiOptions, CARDS_PROMPT, cardsPrompt, 4000);
    console.log('[NoteGenerator] Cards response length:', cardsResponse.length);
    
    // Check for truncation and continue if needed
    if (isResponseTruncated(cardsResponse, 'cards')) {
      console.log('[NoteGenerator] Cards JSON appears truncated, continuing...');
      cardsResponse = await continueGeneration(aiOptions, cardsResponse, 2000);
      console.log('[NoteGenerator] Continued cards length:', cardsResponse.length);
    }

    // ============================================================
    // Parse results
    // ============================================================
    const markdown = mindmapResponse.trim();
    let cards: KnowledgeCardData[] = [];
    
    // Parse cards JSON
    try {
      // Clean up response - remove markdown code blocks if present
      let cleanedCards = cardsResponse.trim();
      if (cleanedCards.startsWith('```json')) {
        cleanedCards = cleanedCards.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleanedCards.startsWith('```')) {
        cleanedCards = cleanedCards.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }
      
      // Extract JSON array
      const jsonMatch = cleanedCards.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        cards = parseCardsJSON(jsonMatch[0]);
      }
    } catch (e) {
      console.error('[NoteGenerator] Failed to parse cards:', e);
    }
    
    console.log('[NoteGenerator] Parsed result - markdown length:', markdown.length, ', cards count:', cards.length);

    // If no cards were generated, try once more with a simpler prompt
    if (cards.length === 0) {
      console.log('[NoteGenerator] No cards generated, retrying with fallback...');
      const fallbackCardsPrompt = `根据以下对话ID和思维导图，生成3-5张知识卡片。

对话ID: ${conversations.map(c => c.id).join(', ')}

思维导图摘要:
${mindmapResponse.substring(0, 2000)}

直接输出JSON数组格式:
[{"title":"标题","content":"内容","tags":["标签"],"conversationIds":["id"]}]`;
      
      const fallbackResponse = await callAI(aiOptions, '生成知识卡片', fallbackCardsPrompt, 2000);
      try {
        const jsonMatch = fallbackResponse.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          cards = parseCardsJSON(jsonMatch[0]);
          console.log('[NoteGenerator] Fallback generated', cards.length, 'cards');
        }
      } catch (e) {
        console.error('[NoteGenerator] Fallback card generation failed:', e);
      }
    }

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

// ============================================================
// Streaming Note Generation
// ============================================================

export interface StreamGenerateNoteEvent {
  type: 'chunk' | 'mindmap_done' | 'cards' | 'done' | 'error';
  content?: string;         // For 'chunk' events
  markdown?: string;        // For 'mindmap_done' event (full markdown)
  cards?: KnowledgeCardData[];  // For 'cards' event
  conversations?: Array<{   // For 'done' event
    id: string;
    title: string;
    messages: Array<{ role: string; content: string; }>;
  }>;
  noteId?: string;          // For 'done' event (saved note ID)
  error?: string;           // For 'error' event
  provider?: string;        // For 'done' event
  model?: string;           // For 'done' event
}

/**
 * Generate note with streaming output
 * Yields events as the generation progresses
 */
export async function* generateNoteStream(
  userId: string,
  categoryId: string,
  aiConfig?: GenerateNoteAIConfig
): AsyncGenerator<StreamGenerateNoteEvent, void, unknown> {
  try {
    // Get category
    const category = await prisma.category.findFirst({
      where: { id: categoryId, userId },
    });

    if (!category) {
      yield { type: 'error', error: '分区不存在' };
      return;
    }

    // Get ALL meaningful conversations in category
    const allConversations = await prisma.conversation.findMany({
      where: { 
        categoryId, 
        userId,
        isMeaningful: true,
      },
      include: {
        messages: {
          where: { isExcluded: false },
          orderBy: { timestamp: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const conversations = allConversations.filter(c => c.messages.length > 0);

    console.log(`[NoteGenerator:Stream] Found ${conversations.length} meaningful conversations in category ${category.name}`);

    if (conversations.length === 0) {
      yield { type: 'error', error: '该分区内没有对话' };
      return;
    }

    // Check content size
    const estimatedTokens = estimateTokenCount(conversations);
    if (estimatedTokens > 100000) {
      yield { type: 'error', error: `对话内容过多（约 ${estimatedTokens} tokens），请减少对话数量后重试` };
      return;
    }

    // Get AI options
    const aiOptions = await getAIOptions(userId, {
      provider: aiConfig?.provider,
      model: aiConfig?.model,
    });

    const conversationText = formatConversationsToText(conversations);
    const conversationIdList = conversations.map(c => `- ${c.id}: ${c.title || '未命名'}`).join('\n');
    
    console.log('[NoteGenerator:Stream] Starting streaming generation...');
    console.log('[NoteGenerator:Stream] Provider:', aiOptions.provider, 'Model:', aiOptions.model);

    // ============================================================
    // Step 1: Stream mindmap generation
    // ============================================================
    const mindmapPrompt = `## 分区名称
${category.name}

## 对话内容（共 ${conversations.length} 个对话）
${conversationText}

---
**要求：**
1. 请根据以上【所有 ${conversations.length} 个对话】的内容，生成结构化思维导图
2. 主题使用「${category.name}」
3. 必须覆盖每个对话中的核心知识点
4. 确保不遗漏任何对话的内容`;

    let fullMarkdown = '';
    
    // Stream mindmap content
    for await (const chunk of callAIStream(aiOptions, MINDMAP_PROMPT, mindmapPrompt, 6000)) {
      fullMarkdown += chunk;
      yield { type: 'chunk', content: chunk };
    }

    console.log('[NoteGenerator:Stream] Mindmap streaming complete, length:', fullMarkdown.length);
    
    // Send mindmap_done event with full markdown
    yield { type: 'mindmap_done', markdown: fullMarkdown.trim() };

    // ============================================================
    // Step 2: Generate cards (non-streaming, since it's JSON)
    // ============================================================
    const cardsPrompt = `## 对话ID列表（必须使用这些真实ID）
${conversationIdList}

## 思维导图内容
${fullMarkdown}

---
**要求：**
1. 根据思维导图中的知识点，生成知识卡片
2. 每个重要知识点生成一张卡片（至少 3 张卡片）
3. conversationIds 必须使用上面提供的真实对话ID
4. 直接输出 JSON 数组，不要添加任何包裹`;

    console.log('[NoteGenerator:Stream] Generating cards...');
    let cardsResponse = await callAI(aiOptions, CARDS_PROMPT, cardsPrompt, 4000);
    
    // Check for truncation
    if (isResponseTruncated(cardsResponse, 'cards')) {
      console.log('[NoteGenerator:Stream] Cards JSON truncated, continuing...');
      cardsResponse = await continueGeneration(aiOptions, cardsResponse, 2000);
    }

    // Parse cards
    let cards: KnowledgeCardData[] = [];
    try {
      let cleanedCards = cardsResponse.trim();
      if (cleanedCards.startsWith('```json')) {
        cleanedCards = cleanedCards.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleanedCards.startsWith('```')) {
        cleanedCards = cleanedCards.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }
      
      const jsonMatch = cleanedCards.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        cards = parseCardsJSON(jsonMatch[0]);
      }
    } catch (e) {
      console.error('[NoteGenerator:Stream] Failed to parse cards:', e);
    }

    // Fallback if no cards
    if (cards.length === 0) {
      console.log('[NoteGenerator:Stream] No cards, trying fallback...');
      const fallbackPrompt = `根据以下对话ID和思维导图，生成3-5张知识卡片。

对话ID: ${conversations.map(c => c.id).join(', ')}

思维导图摘要:
${fullMarkdown.substring(0, 2000)}

直接输出JSON数组格式:
[{"title":"标题","content":"内容","tags":["标签"],"conversationIds":["id"]}]`;
      
      const fallbackResponse = await callAI(aiOptions, '生成知识卡片', fallbackPrompt, 2000);
      try {
        const jsonMatch = fallbackResponse.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          cards = parseCardsJSON(jsonMatch[0]);
        }
      } catch (e) {
        console.error('[NoteGenerator:Stream] Fallback failed:', e);
      }
    }

    console.log('[NoteGenerator:Stream] Generated', cards.length, 'cards');
    yield { type: 'cards', cards };

    // ============================================================
    // Step 3: Save note and return final data
    // ============================================================
    const savedNote = await prisma.generatedNote.create({
      data: {
        categoryId,
        categoryName: category.name,
        markdown: fullMarkdown.trim(),
        conversationCount: conversations.length,
        provider: aiOptions.provider,
        model: aiOptions.model,
        userId,
      },
    });

    // Format conversations for frontend
    const formattedConversations = conversations.map(conv => ({
      id: conv.id,
      title: conv.title || '未命名对话',
      messages: conv.messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
    }));

    yield {
      type: 'done',
      noteId: savedNote.id,
      conversations: formattedConversations,
      provider: aiOptions.provider,
      model: aiOptions.model,
    };

  } catch (error) {
    console.error('[NoteGenerator:Stream] Generation failed:', error);
    yield {
      type: 'error',
      error: error instanceof Error ? error.message : '生成失败，请重试',
    };
  }
}
