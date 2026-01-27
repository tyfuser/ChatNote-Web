/**
 * Document Parser Service
 * 
 * Handles PDF, PPTX, and DOCX document parsing and AI-powered explanation generation
 */

import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { prisma } from '../config/database.js';
import { callAIStream, getAIOptions } from './aiProviderService.js';
import { getWebSocketService } from './websocketService.js';

// Create require for CommonJS modules
const require = createRequire(import.meta.url);

// ============================================================
// Types
// ============================================================

export interface DocumentPage {
  pageNumber: number;
  content: string;
}

export interface ParsedDocument {
  pages: DocumentPage[];
  totalPages: number;
  metadata?: {
    title?: string;
    author?: string;
  };
}

export interface ProcessDocumentOptions {
  taskId: string;
  userId: string;
  aiProvider?: string;
  aiModel?: string;
  categoryId?: string;
  isBilingual?: boolean;
}

// ============================================================
// Prompt Templates
// ============================================================

const DOCUMENT_EXPLAIN_SYSTEM_PROMPT = `你是一位专业的知识讲师，擅长将复杂的文档内容转化为易于理解的讲解。

你的任务是对文档内容进行详细讲解，帮助读者深入理解每一页的核心内容。

讲解要求：
1. 用通俗易懂的语言解释核心概念
2. 对重要知识点进行展开说明，补充相关背景知识
3. 如有公式、专业术语或技术概念，需解释其含义和应用场景
4. 如果内容涉及代码，请解释代码的作用和逻辑
5. 总结该页的关键要点

Markdown 格式要求（必须严格遵守）：
- 标题必须在 # 后加空格，如：## 标题内容
- 列表必须在 - 或数字后加空格，如：- 列表项
- 加粗格式：**文字**（星号紧贴文字，中间无空格）
- 代码块使用三个反引号包裹
- 不要输出原始 Markdown 符号，让内容被正确渲染`;

const DOCUMENT_EXPLAIN_BILINGUAL_SYSTEM_PROMPT = `你是一位专业的双语知识讲师，擅长将英文文档内容转化为中英双语讲解。

你的任务是对英文文档内容进行详细的双语讲解，帮助中文读者理解内容。

讲解要求：
1. 首先提供内容的中文翻译和解释
2. 保留并解释重要的英文专业术语，格式：**中文术语**（English Term）
3. 用通俗易懂的中文解释核心概念
4. 对重要知识点进行展开说明
5. 如有公式或技术概念，需用中文解释其含义
6. 在关键术语后用括号标注英文原文

Markdown 格式要求（必须严格遵守）：
- 标题必须在 # 后加空格，如：## 标题内容
- 列表必须在 - 或数字后加空格，如：- 列表项
- 加粗格式：**文字**（星号紧贴文字，中间无空格）
- 不要使用表格，改用列表说明
- 不要输出原始 Markdown 符号，让内容被正确渲染`;

function buildPagePrompt(pageContent: string, pageNumber: number, totalPages: number, isBilingual: boolean): string {
  const bilingualNote = isBilingual 
    ? '\n\n注意：这是英文文档，请提供中英双语讲解。' 
    : '';
  
  return `【文档第 ${pageNumber} 页 / 共 ${totalPages} 页】

以下是该页的原始内容：

---
${pageContent}
---

请对以上内容进行详细讲解。${bilingualNote}`;
}

// ============================================================
// Document Parsing Functions
// ============================================================

/**
 * Parse PDF document into pages
 */
async function parsePDF(filePath: string): Promise<ParsedDocument> {
  // pdf-parse v1.x is a simple function
  const pdfParse = require('pdf-parse');
  
  const dataBuffer = fs.readFileSync(filePath);
  const data = await pdfParse(dataBuffer);
  
  // pdf-parse doesn't provide per-page content directly
  // We'll split by page markers or use a heuristic
  const fullText = data.text;
  const numPages = data.numpages;
  
  // Try to split by common page break patterns
  // Many PDFs have form feed characters or specific patterns
  let pages: DocumentPage[] = [];
  
  // Simple approach: split evenly if we can't detect page breaks
  const avgCharsPerPage = Math.ceil(fullText.length / numPages);
  
  // Try to find natural break points (paragraphs)
  const paragraphs = fullText.split(/\n\n+/);
  let currentPage = '';
  let currentPageNum = 1;
  
  for (const para of paragraphs) {
    if (currentPage.length + para.length > avgCharsPerPage && currentPageNum < numPages) {
      pages.push({
        pageNumber: currentPageNum,
        content: currentPage.trim(),
      });
      currentPage = para;
      currentPageNum++;
    } else {
      currentPage += (currentPage ? '\n\n' : '') + para;
    }
  }
  
  // Add the last page
  if (currentPage.trim()) {
    pages.push({
      pageNumber: currentPageNum,
      content: currentPage.trim(),
    });
  }
  
  // If we didn't get the expected number of pages, adjust
  while (pages.length < numPages && pages.length > 0) {
    // Split the longest page
    const longestIdx = pages.reduce((maxIdx, page, idx, arr) => 
      page.content.length > arr[maxIdx].content.length ? idx : maxIdx, 0);
    const longest = pages[longestIdx];
    const mid = Math.floor(longest.content.length / 2);
    const splitPoint = longest.content.indexOf('\n', mid) || mid;
    
    pages.splice(longestIdx, 1, 
      { pageNumber: longest.pageNumber, content: longest.content.slice(0, splitPoint).trim() },
      { pageNumber: longest.pageNumber + 0.5, content: longest.content.slice(splitPoint).trim() }
    );
  }
  
  // Renumber pages
  pages = pages.map((p, idx) => ({ pageNumber: idx + 1, content: p.content }));
  
  return {
    pages,
    totalPages: pages.length,
    metadata: {
      title: (data.info as any)?.Title,
      author: (data.info as any)?.Author,
    },
  };
}

/**
 * Parse Word document into pages
 */
async function parseWord(filePath: string): Promise<ParsedDocument> {
  const mammoth = await import('mammoth');
  
  const result = await mammoth.extractRawText({ path: filePath });
  const fullText = result.value;
  
  // Word documents don't have strict page boundaries in the raw text
  // We'll split by sections or create artificial pages based on content length
  const sections = fullText.split(/\n{3,}/); // Split by multiple newlines
  
  // Target ~2000 characters per page for readability
  const TARGET_PAGE_SIZE = 2000;
  const pages: DocumentPage[] = [];
  let currentPage = '';
  let pageNum = 1;
  
  for (const section of sections) {
    if (currentPage.length + section.length > TARGET_PAGE_SIZE && currentPage.trim()) {
      pages.push({
        pageNumber: pageNum++,
        content: currentPage.trim(),
      });
      currentPage = section;
    } else {
      currentPage += (currentPage ? '\n\n' : '') + section;
    }
  }
  
  if (currentPage.trim()) {
    pages.push({
      pageNumber: pageNum,
      content: currentPage.trim(),
    });
  }
  
  return {
    pages: pages.length > 0 ? pages : [{ pageNumber: 1, content: fullText }],
    totalPages: pages.length || 1,
  };
}

/**
 * Parse PowerPoint document into pages (slides)
 */
async function parsePowerPoint(filePath: string): Promise<ParsedDocument> {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const officeParser = require('officeparser');
  
  // officeparser extracts all text from the document
  const text: string = await new Promise((resolve, reject) => {
    officeParser.parseOffice(filePath, (data: string, err: Error | null) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
  
  // For PPTX, we try to identify slide boundaries
  // Common patterns: slide numbers, "Slide X", or significant breaks
  const slidePatterns = [
    /\n(?=Slide\s+\d+)/gi,
    /\n{3,}/g,
    /(?=\d+\.\s+[A-Z])/g,
  ];
  
  let slides: string[] = [text];
  
  // Try to split by slide patterns
  for (const pattern of slidePatterns) {
    if (slides.length === 1 && slides[0].length > 1000) {
      const parts = slides[0].split(pattern).filter(s => s.trim());
      if (parts.length > 1) {
        slides = parts;
        break;
      }
    }
  }
  
  // If still one big chunk, split by character count
  if (slides.length === 1 && slides[0].length > 1500) {
    const TARGET_SLIDE_SIZE = 1000;
    const paragraphs = slides[0].split(/\n\n+/);
    slides = [];
    let current = '';
    
    for (const para of paragraphs) {
      if (current.length + para.length > TARGET_SLIDE_SIZE && current.trim()) {
        slides.push(current.trim());
        current = para;
      } else {
        current += (current ? '\n\n' : '') + para;
      }
    }
    if (current.trim()) {
      slides.push(current.trim());
    }
  }
  
  return {
    pages: slides.map((content, idx) => ({
      pageNumber: idx + 1,
      content: content.trim(),
    })),
    totalPages: slides.length,
  };
}

/**
 * Parse document based on file type
 */
export async function parseDocument(filePath: string, fileType: string): Promise<ParsedDocument> {
  const normalizedType = fileType.toLowerCase();
  
  switch (normalizedType) {
    case 'pdf':
      return parsePDF(filePath);
    case 'docx':
    case 'doc':
      return parseWord(filePath);
    case 'pptx':
    case 'ppt':
      return parsePowerPoint(filePath);
    default:
      throw new Error(`Unsupported file type: ${fileType}`);
  }
}

/**
 * Detect if document is primarily in English
 */
export function detectEnglishDocument(pages: DocumentPage[]): boolean {
  const sampleText = pages.slice(0, 3).map(p => p.content).join(' ');
  
  // Count English vs non-ASCII characters
  const englishChars = (sampleText.match(/[a-zA-Z]/g) || []).length;
  const chineseChars = (sampleText.match(/[\u4e00-\u9fa5]/g) || []).length;
  const totalChars = sampleText.length;
  
  // If more than 60% English and less than 10% Chinese, consider it English
  const englishRatio = englishChars / totalChars;
  const chineseRatio = chineseChars / totalChars;
  
  return englishRatio > 0.5 && chineseRatio < 0.1;
}

// ============================================================
// Document Processing
// ============================================================

/**
 * Process document and generate AI explanations for each page
 */
export async function processDocument(options: ProcessDocumentOptions): Promise<void> {
  const { taskId, userId, aiProvider, aiModel, categoryId, isBilingual } = options;
  
  const wsService = getWebSocketService();
  
  try {
    // Get task info
    const task = await prisma.documentTask.findUnique({
      where: { id: taskId },
    });
    
    if (!task) {
      throw new Error('Task not found');
    }
    
    // Update status to processing
    await prisma.documentTask.update({
      where: { id: taskId },
      data: { status: 'processing' },
    });
    
    wsService.broadcastToTask(taskId, {
      type: 'status',
      status: 'processing',
    });
    
    // Parse document
    console.log(`[DocumentParser] Parsing document: ${task.filePath}`);
    const parsed = await parseDocument(task.filePath, task.fileType);
    
    // Auto-detect bilingual need if not specified
    const needBilingual = isBilingual ?? detectEnglishDocument(parsed.pages);
    
    // Update total pages
    await prisma.documentTask.update({
      where: { id: taskId },
      data: { 
        totalPages: parsed.totalPages,
        isBilingual: needBilingual,
      },
    });
    
    wsService.broadcastToTask(taskId, {
      type: 'progress',
      currentPage: 0,
      totalPages: parsed.totalPages,
    });
    
    // Create conversation to store results
    const conversation = await prisma.conversation.create({
      data: {
        title: `文档讲解：${task.fileName}`,
        platform: 'document',
        userId: task.userId,
        categoryId: categoryId || null,
        note: `从文档 "${task.fileName}" 自动生成的讲解笔记`,
      },
    });
    
    // Update task with conversation ID
    await prisma.documentTask.update({
      where: { id: taskId },
      data: { conversationId: conversation.id },
    });
    
    // Get AI options
    const aiOptions = await getAIOptions(userId, {
      provider: aiProvider,
      model: aiModel,
    });
    
    console.log(`[DocumentParser] Processing ${parsed.totalPages} pages with ${aiOptions.provider}/${aiOptions.model}`);
    
    const systemPrompt = needBilingual 
      ? DOCUMENT_EXPLAIN_BILINGUAL_SYSTEM_PROMPT 
      : DOCUMENT_EXPLAIN_SYSTEM_PROMPT;
    
    // Process each page
    for (let i = 0; i < parsed.pages.length; i++) {
      const page = parsed.pages[i];
      
      // Check if task was cancelled
      const currentTask = await prisma.documentTask.findUnique({
        where: { id: taskId },
        select: { status: true },
      });
      
      if (currentTask?.status === 'cancelled') {
        console.log(`[DocumentParser] Task ${taskId} was cancelled`);
        return;
      }
      
      // Update progress
      await prisma.documentTask.update({
        where: { id: taskId },
        data: { currentPage: i + 1 },
      });
      
      wsService.broadcastToTask(taskId, {
        type: 'progress',
        currentPage: i + 1,
        totalPages: parsed.totalPages,
      });
      
      // Save user message (page content summary)
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'user',
          content: `【第 ${i + 1} 页 / 共 ${parsed.totalPages} 页】\n\n${page.content.slice(0, 500)}${page.content.length > 500 ? '...' : ''}`,
        },
      });
      
      // Generate AI explanation with streaming
      const userPrompt = buildPagePrompt(page.content, i + 1, parsed.totalPages, needBilingual);
      let aiResponse = '';
      
      wsService.broadcastToTask(taskId, {
        type: 'page_start',
        pageNumber: i + 1,
      });
      
      try {
        for await (const chunk of callAIStream(aiOptions, systemPrompt, userPrompt, 4000)) {
          aiResponse += chunk;
          wsService.broadcastToTask(taskId, {
            type: 'content',
            pageNumber: i + 1,
            chunk,
          });
        }
      } catch (aiError) {
        console.error(`[DocumentParser] AI error on page ${i + 1}:`, aiError);
        aiResponse = `生成第 ${i + 1} 页讲解时出错：${aiError instanceof Error ? aiError.message : '未知错误'}`;
      }
      
      // Save assistant message
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'assistant',
          content: aiResponse,
        },
      });
      
      wsService.broadcastToTask(taskId, {
        type: 'page_complete',
        pageNumber: i + 1,
        content: aiResponse,
      });
      
      console.log(`[DocumentParser] Completed page ${i + 1}/${parsed.totalPages}`);
    }
    
    // Update task as completed
    await prisma.documentTask.update({
      where: { id: taskId },
      data: { 
        status: 'completed',
        completedAt: new Date(),
        aiProvider: aiOptions.provider,
        aiModel: aiOptions.model,
      },
    });
    
    wsService.broadcastToTask(taskId, {
      type: 'done',
      conversationId: conversation.id,
    });
    
    console.log(`[DocumentParser] Task ${taskId} completed successfully`);
    
  } catch (error) {
    console.error(`[DocumentParser] Task ${taskId} failed:`, error);
    
    await prisma.documentTask.update({
      where: { id: taskId },
      data: { 
        status: 'failed',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
    });
    
    wsService.broadcastToTask(taskId, {
      type: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

/**
 * Cancel a document processing task
 */
export async function cancelTask(taskId: string, userId: string): Promise<boolean> {
  const task = await prisma.documentTask.findFirst({
    where: { id: taskId, userId },
  });
  
  if (!task) {
    return false;
  }
  
  if (task.status === 'completed' || task.status === 'failed') {
    return false;
  }
  
  await prisma.documentTask.update({
    where: { id: taskId },
    data: { status: 'cancelled' },
  });
  
  const wsService = getWebSocketService();
  wsService.broadcastToTask(taskId, {
    type: 'cancelled',
  });
  
  return true;
}

/**
 * Get task status
 */
export async function getTaskStatus(taskId: string, userId: string) {
  return prisma.documentTask.findFirst({
    where: { id: taskId, userId },
  });
}

/**
 * Get user's tasks
 */
export async function getUserTasks(userId: string, limit: number = 20) {
  return prisma.documentTask.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

/**
 * Clean up old completed/failed tasks and their files
 */
export async function cleanupOldTasks(daysOld: number = 7): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  const oldTasks = await prisma.documentTask.findMany({
    where: {
      status: { in: ['completed', 'failed', 'cancelled'] },
      createdAt: { lt: cutoffDate },
    },
  });
  
  let deletedCount = 0;
  
  for (const task of oldTasks) {
    try {
      // Delete file if exists
      if (task.filePath && fs.existsSync(task.filePath)) {
        fs.unlinkSync(task.filePath);
        
        // Try to remove parent directory if empty
        const dir = path.dirname(task.filePath);
        const files = fs.readdirSync(dir);
        if (files.length === 0) {
          fs.rmdirSync(dir);
        }
      }
      
      // Delete task record
      await prisma.documentTask.delete({
        where: { id: task.id },
      });
      
      deletedCount++;
    } catch (err) {
      console.error(`[DocumentParser] Failed to cleanup task ${task.id}:`, err);
    }
  }
  
  return deletedCount;
}
