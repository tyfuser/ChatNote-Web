import { Request, Response } from 'express';
import { body } from 'express-validator';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

// AI Settings interface
interface AISettings {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  selectedModel?: string;
}

// Validation rules
export const updateAISettingsValidation = [
  body('provider').optional().trim(),
  body('apiKey').optional().trim(),
  body('baseUrl').optional().trim(),
  body('selectedModel').optional().trim(),
];

/**
 * Get current user's AI settings
 * GET /api/settings/ai
 */
export const getAISettings = asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: { 
      aiSettings: true,
      isBetaUser: true,
      allowedModels: true,
    },
  });

  if (!user) {
    return sendError(res, '用户不存在', 404);
  }

  // Mask the API key for security (show only last 4 chars)
  const settings = user.aiSettings as AISettings | null;
  if (settings?.apiKey) {
    settings.apiKey = maskApiKey(settings.apiKey);
  }

  // 返回用户的模型限制和内测状态
  sendSuccess(res, {
    ...(settings || {}),
    isBetaUser: user.isBetaUser,
    allowedModels: user.allowedModels || [],
  });
});

/**
 * Update current user's AI settings
 * PUT /api/settings/ai
 */
export const updateAISettings = asyncHandler(async (req: Request, res: Response) => {
  const { provider, apiKey, baseUrl, selectedModel } = req.body;
  const userId = req.user!.id;

  // Get current settings
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { aiSettings: true },
  });

  const currentSettings = (user?.aiSettings as unknown as AISettings) || {} as AISettings;

  // Only update provided fields
  // If apiKey is masked (contains ***), keep the original
  const newSettings: AISettings = {
    provider: provider ?? currentSettings.provider ?? '',
    apiKey: apiKey && !apiKey.includes('***') ? apiKey : currentSettings.apiKey ?? '',
    baseUrl: baseUrl ?? currentSettings.baseUrl,
    selectedModel: selectedModel ?? currentSettings.selectedModel,
  };

  await prisma.user.update({
    where: { id: userId },
    data: { aiSettings: JSON.parse(JSON.stringify(newSettings)) },
  });

  // Return masked settings
  const maskedSettings = { ...newSettings };
  if (maskedSettings.apiKey) {
    maskedSettings.apiKey = maskApiKey(maskedSettings.apiKey);
  }

  sendSuccess(res, maskedSettings);
});

/**
 * Get full AI settings (for plugin sync, includes unmasked API key)
 * GET /api/settings/ai/full
 */
export const getFullAISettings = asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: { aiSettings: true },
  });

  if (!user) {
    return sendError(res, '用户不存在', 404);
  }

  sendSuccess(res, user.aiSettings || {});
});

/**
 * Delete AI settings
 * DELETE /api/settings/ai
 */
export const deleteAISettings = asyncHandler(async (req: Request, res: Response) => {
  const { Prisma } = await import('@prisma/client');
  await prisma.user.update({
    where: { id: req.user!.id },
    data: { aiSettings: Prisma.JsonNull },
  });

  sendSuccess(res, { message: 'AI 设置已清除' });
});

/**
 * Fetch available models from AI provider
 * POST /api/settings/ai/models
 */
export const fetchModels = asyncHandler(async (req: Request, res: Response) => {
  const { provider, apiKey, baseUrl, useBetaKey, useOwnKey } = req.body;
  const userId = req.user!.id;

  // 获取用户信息
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { 
      aiSettings: true,
      isBetaUser: true,
      allowedModels: true,
      apiAssignments: {
        where: { isActive: true },
        include: {
          apiKey: {
            select: { apiKey: true, provider: true, supportedModels: true },
          },
        },
      },
    },
  });

  if (!user) {
    return sendError(res, '用户不存在', 404);
  }

  // 用户使用自己的密钥时不受模型限制
  const shouldApplyModelRestriction = !useOwnKey && user.isBetaUser;

  // 确定使用的 API 密钥
  let apiKeyToUse = apiKey;
  let providerToUse = provider;
  
  // 如果是内测用户且请求使用分配的密钥
  if (useBetaKey && user.isBetaUser && user.apiAssignments.length > 0) {
    const assignment = user.apiAssignments[0];
    apiKeyToUse = assignment.apiKey.apiKey;
    providerToUse = providerToUse || assignment.apiKey.provider;
    
    // 如果有 supportedModels，直接使用（更快）
    if (assignment.apiKey.supportedModels && assignment.apiKey.supportedModels.length > 0) {
      let models = assignment.apiKey.supportedModels.map((id: string) => ({
        id,
        name: formatModelName(id),
      }));
      
      // 应用用户的模型限制（仅当使用分配的密钥时）
      if (shouldApplyModelRestriction && user.allowedModels && user.allowedModels.length > 0) {
        models = models.filter((m: { id: string }) => user.allowedModels.includes(m.id));
      }
      
      return sendSuccess(res, { models });
    }
  } else if (!provider || !apiKey) {
    return sendError(res, '请提供 provider 和 apiKey', 400);
  }

  try {
    let models: { id: string; name: string; maxOutputTokens?: number }[] = [];

    if (provider === 'openai' || provider === 'deepseek' || provider === 'custom') {
      // OpenAI-compatible API
      const baseUrlToUse = baseUrl || (provider === 'deepseek' ? 'https://api.deepseek.com' : 'https://api.openai.com/v1');
      
      const response = await fetch(`${baseUrlToUse}/models`, {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
        throw new Error(error.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json() as { data?: Array<{ id: string }> };
      
      // Filter and sort models
      models = (data.data || [])
        .filter((model: any) => {
          const id = model.id.toLowerCase();
          // For DeepSeek, include chat models
          if (provider === 'deepseek') {
            return id.includes('chat') || id.includes('deepseek');
          }
          // For OpenAI, include GPT models
          if (provider === 'openai') {
            return id.includes('gpt') && 
                   !id.includes('instruct') &&
                   !id.includes('vision') &&
                   !id.includes('realtime');
          }
          // For custom, include all
          return true;
        })
        .map((model: any) => ({
          id: model.id,
          name: formatModelName(model.id),
        }))
        .sort((a: any, b: any) => {
          // Priority order for common models
          const priority = ['gpt-4o', 'gpt-4-turbo', 'gpt-4', 'gpt-3.5-turbo', 'deepseek-chat', 'deepseek-coder'];
          const aIndex = priority.findIndex(p => a.id.includes(p));
          const bIndex = priority.findIndex(p => b.id.includes(p));
          
          if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
          if (aIndex !== -1) return -1;
          if (bIndex !== -1) return 1;
          return a.id.localeCompare(b.id);
        });
    } else if (provider === 'qwen') {
      // 通义千问 (Qwen) - 阿里云 DashScope
      // 文档: https://help.aliyun.com/zh/model-studio/developer-reference/use-qwen-by-calling-api
      models = [
        { id: 'qwen-turbo', name: 'Qwen Turbo (快速)', maxOutputTokens: 8192 },
        { id: 'qwen-plus', name: 'Qwen Plus (均衡)', maxOutputTokens: 8192 },
        { id: 'qwen-max', name: 'Qwen Max (最强)', maxOutputTokens: 8192 },
        { id: 'qwen-max-longcontext', name: 'Qwen Max 长文本', maxOutputTokens: 16384 },
        { id: 'qwen-turbo-latest', name: 'Qwen Turbo 最新', maxOutputTokens: 8192 },
        { id: 'qwen-plus-latest', name: 'Qwen Plus 最新', maxOutputTokens: 8192 },
        { id: 'qwen-max-latest', name: 'Qwen Max 最新', maxOutputTokens: 8192 },
      ];
    } else if (provider === 'zhipu') {
      // 智谱 AI (GLM)
      // 文档: https://open.bigmodel.cn/dev/api
      models = [
        { id: 'glm-4-flash', name: 'GLM-4 Flash (快速免费)', maxOutputTokens: 4096 },
        { id: 'glm-4-air', name: 'GLM-4 Air (高性价比)', maxOutputTokens: 4096 },
        { id: 'glm-4', name: 'GLM-4 (标准)', maxOutputTokens: 4096 },
        { id: 'glm-4-plus', name: 'GLM-4 Plus (增强)', maxOutputTokens: 4096 },
        { id: 'glm-4-long', name: 'GLM-4 Long (长文本)', maxOutputTokens: 4096 },
        { id: 'glm-3-turbo', name: 'GLM-3 Turbo', maxOutputTokens: 4096 },
      ];
    } else if (provider === 'anthropic') {
      // Anthropic doesn't have a models list API, return known models
      models = [
        { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet' },
        { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku' },
        { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus' },
        { id: 'claude-3-sonnet-20240229', name: 'Claude 3 Sonnet' },
        { id: 'claude-3-haiku-20240307', name: 'Claude 3 Haiku' },
      ];
    } else if (provider === 'google') {
      // Google Gemini API - try dynamic fetch, fallback to static list
      const defaultGeminiModels = [
        { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' },
        { id: 'gemini-2.0-flash-lite', name: 'Gemini 2.0 Flash Lite' },
        { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro' },
        { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash' },
        { id: 'gemini-1.5-flash-8b', name: 'Gemini 1.5 Flash 8B' },
        { id: 'gemini-pro', name: 'Gemini Pro' },
      ];

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
        );

        if (!response.ok) {
          const error = await response.json().catch(() => ({})) as { error?: { message?: string; status?: string } };
          // If it's a location error, use default models
          if (error.error?.message?.includes('location') || error.error?.status === 'PERMISSION_DENIED') {
            console.log('Gemini API not available in this region, using default models');
            models = defaultGeminiModels;
          } else {
            throw new Error(error.error?.message || `HTTP ${response.status}`);
          }
        } else {
          const data = await response.json() as { models?: Array<{ name: string; displayName?: string; supportedGenerationMethods?: string[] }> };
          
          models = (data.models || [])
            .filter((model: any) => {
              const methods = model.supportedGenerationMethods || [];
              return methods.includes('generateContent');
            })
            .map((model: any) => ({
              id: model.name.replace('models/', ''),
              name: model.displayName || model.name.replace('models/', ''),
            }))
            .sort((a: any, b: any) => {
              const priority = ['gemini-2.0', 'gemini-1.5', 'gemini-pro'];
              const aIndex = priority.findIndex(p => a.id.includes(p));
              const bIndex = priority.findIndex(p => b.id.includes(p));
              
              if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
              if (aIndex !== -1) return -1;
              if (bIndex !== -1) return 1;
              return a.id.localeCompare(b.id);
            });
        }
      } catch (fetchError: any) {
        // Network error or other issues, use default models
        console.log('Failed to fetch Gemini models, using defaults:', fetchError.message);
        models = defaultGeminiModels;
      }
    } else {
      return sendError(res, '不支持的 provider', 400);
    }

    // 应用用户的模型限制（仅当使用分配的密钥时）
    if (shouldApplyModelRestriction && user.allowedModels && user.allowedModels.length > 0) {
      models = models.filter(m => user.allowedModels.includes(m.id));
    }

    sendSuccess(res, { models });
  } catch (error: any) {
    console.error('Fetch models error:', error);
    
    // Parse error message for user-friendly response
    const message = error?.message || String(error);
    if (message.includes('401') || message.includes('Unauthorized') || message.includes('API key')) {
      return sendError(res, 'API Key 无效，请检查配置', 401);
    }
    if (message.includes('403')) {
      return sendError(res, 'API Key 权限不足', 403);
    }
    if (message.includes('429') || message.includes('rate limit')) {
      return sendError(res, '请求过于频繁，请稍后重试', 429);
    }
    
    return sendError(res, `获取模型列表失败: ${message}`, 500);
  }
});

// Helper function to format model name
function formatModelName(id: string): string {
  const cleaned = id
    .replace(/-\d{4}-\d{2}-\d{2}$/, '')
    .replace(/-\d{4}$/, '');
  
  return cleaned
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// Helper function to mask API key
function maskApiKey(key: string): string {
  if (key.length <= 8) {
    return '****' + key.slice(-4);
  }
  return key.slice(0, 4) + '****' + key.slice(-4);
}
