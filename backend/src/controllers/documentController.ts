/**
 * Document Controller
 * 
 * Handles document upload, task management, and streaming
 */

import { Request, Response } from 'express';
import { body, query } from 'express-validator';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError, sendPaginated } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { processDocument, cancelTask } from '../services/documentParserService.js';

// ============================================================
// File Upload Configuration
// ============================================================

// Ensure upload directory exists
const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'documents');

function ensureUploadDir(userId: string): string {
  const userDir = path.join(UPLOAD_DIR, userId);
  if (!fs.existsSync(userDir)) {
    fs.mkdirSync(userDir, { recursive: true });
  }
  return userDir;
}

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const userId = (req as any).user?.id;
    if (!userId) {
      cb(new Error('User not authenticated'), '');
      return;
    }
    const userDir = ensureUploadDir(userId);
    cb(null, userDir);
  },
  filename: (_req, file, cb) => {
    // Generate unique filename with timestamp
    const timestamp = Date.now();
    const ext = path.extname(file.originalname);
    const safeName = file.originalname
      .replace(ext, '')
      .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_')
      .slice(0, 50);
    cb(null, `${timestamp}-${safeName}${ext}`);
  },
});

// File filter for allowed types
const fileFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // docx
    'application/msword', // doc
    'application/vnd.openxmlformats-officedocument.presentationml.presentation', // pptx
    'application/vnd.ms-powerpoint', // ppt
  ];
  
  const allowedExts = ['.pdf', '.docx', '.doc', '.pptx', '.ppt'];
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('不支持的文件类型。仅支持 PDF、Word (DOC/DOCX)、PowerPoint (PPT/PPTX)'));
  }
};

// Create multer instance
export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max
  },
});

// ============================================================
// Validation Rules
// ============================================================

export const uploadValidation = [
  body('categoryId').optional().trim(),
  body('isBilingual').optional().isBoolean().toBoolean(),
  body('aiProvider').optional().trim(),
  body('aiModel').optional().trim(),
];

export const getTasksValidation = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('status').optional().trim(),
];

// ============================================================
// Utility Functions
// ============================================================

function getFileType(filename: string): string {
  const ext = path.extname(filename).toLowerCase().replace('.', '');
  return ext;
}

// ============================================================
// Controller Functions
// ============================================================

/**
 * Upload document and start processing
 * POST /api/document/upload
 */
export const uploadDocument = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const file = req.file;
  
  if (!file) {
    return sendError(res, '请上传文件', 400);
  }
  
  // Parse options from request body
  const categoryId = req.body.categoryId || null;
  const isBilingual = req.body.isBilingual === 'true' || req.body.isBilingual === true;
  const aiProvider = req.body.aiProvider || undefined;
  const aiModel = req.body.aiModel || undefined;
  
  // Check for existing processing task (only one at a time per user)
  const existingTask = await prisma.documentTask.findFirst({
    where: {
      userId,
      status: { in: ['pending', 'processing'] },
    },
  });
  
  if (existingTask) {
    // Delete uploaded file
    fs.unlinkSync(file.path);
    return sendError(res, '您已有一个正在处理的任务，请等待完成后再上传新文档', 400);
  }
  
  // If categoryId provided, verify it belongs to user
  if (categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: categoryId, userId },
    });
    
    if (!category) {
      fs.unlinkSync(file.path);
      return sendError(res, '分区不存在', 404);
    }
  }
  
  // Create task record
  const task = await prisma.documentTask.create({
    data: {
      userId,
      fileName: file.originalname,
      fileType: getFileType(file.originalname),
      filePath: file.path,
      fileSize: file.size,
      categoryId,
      isBilingual,
      aiProvider,
      aiModel,
      status: 'pending',
    },
  });
  
  // Start processing in background
  setImmediate(() => {
    processDocument({
      taskId: task.id,
      userId,
      aiProvider,
      aiModel,
      categoryId,
      isBilingual,
    }).catch(err => {
      console.error(`[DocumentController] Background processing error for task ${task.id}:`, err);
    });
  });
  
  sendSuccess(res, {
    taskId: task.id,
    fileName: task.fileName,
    fileType: task.fileType,
    status: task.status,
    message: '文档已上传，开始处理...',
  }, 201);
});

/**
 * Get user's document tasks
 * GET /api/document/tasks
 */
export const getTasks = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const { page = 1, limit = 20, status } = req.query;
  
  const where: any = { userId };
  if (status) {
    where.status = status;
  }
  
  const [tasks, total] = await Promise.all([
    prisma.documentTask.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.documentTask.count({ where }),
  ]);
  
  sendPaginated(res, tasks, Number(page), Number(limit), total);
});

/**
 * Get single task status
 * GET /api/document/tasks/:id
 */
export const getTask = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  const task = await prisma.documentTask.findFirst({
    where: { id, userId },
  });
  
  if (!task) {
    return sendError(res, '任务不存在', 404);
  }
  
  sendSuccess(res, task);
});

/**
 * Cancel a processing task
 * POST /api/document/tasks/:id/cancel
 */
export const cancelTaskController = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  const success = await cancelTask(id, userId);
  
  if (!success) {
    return sendError(res, '任务不存在或无法取消', 400);
  }
  
  sendSuccess(res, { message: '任务已取消' });
});

/**
 * Delete a completed/failed task
 * DELETE /api/document/tasks/:id
 */
export const deleteTask = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  const task = await prisma.documentTask.findFirst({
    where: { id, userId },
  });
  
  if (!task) {
    return sendError(res, '任务不存在', 404);
  }
  
  // Can only delete completed, failed, or cancelled tasks
  if (!['completed', 'failed', 'cancelled'].includes(task.status)) {
    return sendError(res, '只能删除已完成、失败或已取消的任务', 400);
  }
  
  // Delete file if exists
  if (task.filePath && fs.existsSync(task.filePath)) {
    try {
      fs.unlinkSync(task.filePath);
    } catch (err) {
      console.error(`[DocumentController] Failed to delete file ${task.filePath}:`, err);
    }
  }
  
  // Delete task record
  await prisma.documentTask.delete({
    where: { id },
  });
  
  sendSuccess(res, { message: '任务已删除' });
});

/**
 * Get document file for preview
 * GET /api/document/tasks/:id/file
 */
export const getDocumentFile = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  const task = await prisma.documentTask.findFirst({
    where: { id, userId },
  });
  
  if (!task) {
    return sendError(res, '任务不存在', 404);
  }
  
  if (!task.filePath || !fs.existsSync(task.filePath)) {
    return sendError(res, '文件不存在', 404);
  }
  
  // Set appropriate content type based on file type
  const contentTypes: Record<string, string> = {
    pdf: 'application/pdf',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ppt: 'application/vnd.ms-powerpoint',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    doc: 'application/msword',
  };
  
  const contentType = contentTypes[task.fileType] || 'application/octet-stream';
  
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(task.fileName)}"`);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  
  const fileStream = fs.createReadStream(task.filePath);
  fileStream.pipe(res);
});

/**
 * Stream task progress (SSE fallback for clients not using WebSocket)
 * GET /api/document/tasks/:id/stream
 */
export const streamTaskProgress = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  // Verify task exists and belongs to user
  const task = await prisma.documentTask.findFirst({
    where: { id, userId },
  });
  
  if (!task) {
    return sendError(res, '任务不存在', 404);
  }
  
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  
  // Send initial status
  res.write(`data: ${JSON.stringify({ type: 'status', ...task })}\n\n`);
  
  // If task is already completed/failed, just close
  if (['completed', 'failed', 'cancelled'].includes(task.status)) {
    res.write(`data: ${JSON.stringify({ type: 'done', status: task.status })}\n\n`);
    res.end();
    return;
  }
  
  // Poll for updates
  const pollInterval = setInterval(async () => {
    try {
      const currentTask = await prisma.documentTask.findUnique({
        where: { id },
      });
      
      if (!currentTask) {
        clearInterval(pollInterval);
        res.end();
        return;
      }
      
      // Send progress update
      res.write(`data: ${JSON.stringify({
        type: 'progress',
        currentPage: currentTask.currentPage,
        totalPages: currentTask.totalPages,
        status: currentTask.status,
      })}\n\n`);
      
      // If completed, send done and close
      if (['completed', 'failed', 'cancelled'].includes(currentTask.status)) {
        res.write(`data: ${JSON.stringify({
          type: 'done',
          status: currentTask.status,
          conversationId: currentTask.conversationId,
          error: currentTask.error,
        })}\n\n`);
        clearInterval(pollInterval);
        res.end();
      }
    } catch (err) {
      console.error('[DocumentController] Polling error:', err);
      clearInterval(pollInterval);
      res.end();
    }
  }, 2000); // Poll every 2 seconds
  
  // Handle client disconnect
  req.on('close', () => {
    clearInterval(pollInterval);
  });
});

/**
 * Retry a failed task
 * POST /api/document/tasks/:id/retry
 */
export const retryTask = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.id;
  
  const task = await prisma.documentTask.findFirst({
    where: { id, userId },
  });
  
  if (!task) {
    return sendError(res, '任务不存在', 404);
  }
  
  if (task.status !== 'failed') {
    return sendError(res, '只能重试失败的任务', 400);
  }
  
  // Check if file still exists
  if (!task.filePath || !fs.existsSync(task.filePath)) {
    return sendError(res, '原文件已被删除，无法重试', 400);
  }
  
  // Reset task status
  await prisma.documentTask.update({
    where: { id },
    data: {
      status: 'pending',
      currentPage: 0,
      error: null,
      conversationId: null,
    },
  });
  
  // Start processing in background
  setImmediate(() => {
    processDocument({
      taskId: task.id,
      userId,
      aiProvider: task.aiProvider || undefined,
      aiModel: task.aiModel || undefined,
      categoryId: task.categoryId || undefined,
      isBilingual: task.isBilingual,
    }).catch(err => {
      console.error(`[DocumentController] Retry processing error for task ${task.id}:`, err);
    });
  });
  
  sendSuccess(res, { message: '任务已重新开始' });
});
