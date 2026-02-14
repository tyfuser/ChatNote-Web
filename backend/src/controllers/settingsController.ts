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

  // 确定使用的 API 密钥和厂商
  let providerToUse = provider;
  
  // 确定要使用的 API 密钥
  let apiKeyToUse = apiKey;
  
  // 如果是内测用户且请求使用分配的密钥
  if (useBetaKey && user.isBetaUser && user.apiAssignments.length > 0) {
    const assignment = user.apiAssignments[0];
    providerToUse = providerToUse || assignment.apiKey.provider;
    apiKeyToUse = assignment.apiKey.apiKey;
    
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
  } else if (useOwnKey || (!apiKey && user.aiSettings)) {
    // 使用用户保存的密钥
    const settings = user.aiSettings as AISettings | null;
    if (settings?.apiKey) {
      apiKeyToUse = settings.apiKey;
      providerToUse = providerToUse || settings.provider;
    }
  }
  
  if (!providerToUse || !apiKeyToUse) {
    return sendError(res, '请提供 provider 和 apiKey，或先保存 AI 设置', 400);
  }

  try {
    let models: { id: string; name: string; maxOutputTokens?: number }[] = [];

    if (providerToUse === 'deepseek') {
      // DeepSeek - 动态获取 + 最新模型列表兜底
      // 文档: https://api-docs.deepseek.com/zh-cn/updates
      // 2025-12: DeepSeek-V3.2 是最新版本
      const defaultDeepSeekModels = [
        { id: 'deepseek-chat', name: 'DeepSeek Chat (V3.2 非思考模式)' },
        { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner (V3.2 思考模式)' },
      ];
      
      try {
        const response = await fetch('https://api.deepseek.com/models', {
          headers: {
            'Authorization': `Bearer ${apiKeyToUse}`,
            'Content-Type': 'application/json',
          },
        });

        if (response.ok) {
          const data = await response.json() as { data?: Array<{ id: string; owned_by?: string }> };
          const apiModels = (data.data || [])
            .filter((model: any) => {
              const id = model.id.toLowerCase();
              // 排除嵌入模型和不相关的模型
              return !id.includes('embed') && !id.includes('whisper');
            })
            .map((model: any) => ({
              id: model.id,
              name: formatModelName(model.id),
            }));
          
          if (apiModels.length > 0) {
            // 合并 API 返回的模型和默认模型，去重
            const allModelIds = new Set(apiModels.map((m: { id: string }) => m.id));
            const mergedModels = [...apiModels];
            for (const dm of defaultDeepSeekModels) {
              if (!allModelIds.has(dm.id)) {
                mergedModels.push(dm);
              }
            }
            models = mergedModels;
          } else {
            models = defaultDeepSeekModels;
          }
        } else {
          models = defaultDeepSeekModels;
        }
      } catch {
        models = defaultDeepSeekModels;
      }
    } else if (providerToUse === 'openai' || providerToUse === 'custom') {
      // OpenAI-compatible API
      const baseUrlToUse = baseUrl || 'https://api.openai.com/v1';
      
      const response = await fetch(`${baseUrlToUse}/models`, {
        headers: {
          'Authorization': `Bearer ${apiKeyToUse}`,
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
          // For OpenAI, include GPT and o1/o3 models
          if (providerToUse === 'openai') {
            return (id.includes('gpt') || id.startsWith('o1') || id.startsWith('o3')) && 
                   !id.includes('instruct') &&
                   !id.includes('vision') &&
                   !id.includes('realtime') &&
                   !id.includes('audio');
          }
          // For custom, include all chat-capable models
          return !id.includes('embed') && !id.includes('whisper') && !id.includes('tts') && !id.includes('dall-e');
        })
        .map((model: any) => ({
          id: model.id,
          name: formatModelName(model.id),
        }))
        .sort((a: any, b: any) => {
          // Priority order for common models
          const priority = ['o3', 'o1', 'gpt-4o', 'gpt-4-turbo', 'gpt-4', 'gpt-3.5-turbo'];
          const aIndex = priority.findIndex(p => a.id.includes(p));
          const bIndex = priority.findIndex(p => b.id.includes(p));
          
          if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
          if (aIndex !== -1) return -1;
          if (bIndex !== -1) return 1;
          return a.id.localeCompare(b.id);
        });
    } else if (providerToUse === 'qwen') {
      // 通义千问 (Qwen) - 阿里云 DashScope，兼容 OpenAI 格式
      // 文档: https://help.aliyun.com/zh/model-studio/qwen-api-reference
      // 2026-02: Qwen2.5/Qwen3 系列是最新版本
      const fallbackModels = [
        // Qwen 商业版 (推荐)
        { id: 'qwen-max', name: 'Qwen Max (最强)' },
        { id: 'qwen-max-latest', name: 'Qwen Max Latest' },
        { id: 'qwen-plus', name: 'Qwen Plus (均衡)' },
        { id: 'qwen-plus-latest', name: 'Qwen Plus Latest' },
        { id: 'qwen-turbo', name: 'Qwen Turbo (快速)' },
        { id: 'qwen-turbo-latest', name: 'Qwen Turbo Latest' },
        { id: 'qwen-long', name: 'Qwen Long (长文本)' },
        // QwQ 推理模型
        { id: 'qwq-plus', name: 'QwQ Plus (推理)' },
        { id: 'qwq-32b', name: 'QwQ 32B' },
        // Qwen2.5 开源版
        { id: 'qwen2.5-72b-instruct', name: 'Qwen2.5 72B' },
        { id: 'qwen2.5-32b-instruct', name: 'Qwen2.5 32B' },
        { id: 'qwen2.5-14b-instruct', name: 'Qwen2.5 14B' },
        { id: 'qwen2.5-7b-instruct', name: 'Qwen2.5 7B' },
      ];
      
      try {
        const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/models', {
          headers: {
            'Authorization': `Bearer ${apiKeyToUse}`,
            'Content-Type': 'application/json',
          },
        });

        if (response.ok) {
          const data = await response.json() as { data?: Array<{ id: string; owned_by?: string }> };
          const apiModels = (data.data || [])
            .filter((model: any) => {
              const id = model.id.toLowerCase();
              // 只保留文本生成模型，排除嵌入、语音、图像模型
              return !id.includes('embed') && 
                     !id.includes('audio') && 
                     !id.includes('vl') &&  // 视觉语言模型
                     !id.includes('math') && // 数学专用
                     !id.includes('coder') && // 代码专用（可选保留）
                     (id.includes('qwen') || id.includes('qwq')); // 只保留 Qwen 系列
            })
            .map((model: any) => ({
              id: model.id,
              name: formatModelName(model.id),
            }))
            .sort((a: any, b: any) => {
              // 优先级排序
              const priority = ['qwen-max', 'qwen-plus', 'qwen-turbo', 'qwen-long', 'qwen2.5', 'qwq'];
              const aIndex = priority.findIndex(p => a.id.includes(p));
              const bIndex = priority.findIndex(p => b.id.includes(p));
              if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
              if (aIndex !== -1) return -1;
              if (bIndex !== -1) return 1;
              return a.id.localeCompare(b.id);
            });
          
          models = apiModels.length > 0 ? apiModels : fallbackModels;
        } else {
          models = fallbackModels;
        }
      } catch {
        models = fallbackModels;
      }
    } else if (providerToUse === 'zhipu') {
      // 智谱 AI (GLM) - 兼容 OpenAI 格式
      // 文档: https://open.bigmodel.cn/dev/api
      // 2026-02: GLM-5/GLM-Z1 系列是最新版本
      const fallbackModels = [
        // GLM-5 系列 (最新)
        { id: 'glm-5', name: 'GLM-5 (最强)' },
        { id: 'glm-5-plus', name: 'GLM-5 Plus' },
        // GLM-Z1 推理模型
        { id: 'glm-z1-32b', name: 'GLM-Z1 32B (深度推理)' },
        { id: 'glm-z1-rumination-32b', name: 'GLM-Z1 Rumination (反思推理)' },
        // GLM-4 系列
        { id: 'glm-4-plus', name: 'GLM-4 Plus' },
        { id: 'glm-4-0520', name: 'GLM-4 0520' },
        { id: 'glm-4', name: 'GLM-4' },
        { id: 'glm-4-air', name: 'GLM-4 Air (高性价比)' },
        { id: 'glm-4-airx', name: 'GLM-4 AirX (快速)' },
        { id: 'glm-4-long', name: 'GLM-4 Long (长文本)' },
        { id: 'glm-4-flash', name: 'GLM-4 Flash (免费)' },
        { id: 'glm-4-flashx', name: 'GLM-4 FlashX' },
      ];
      
      try {
        const response = await fetch('https://open.bigmodel.cn/api/paas/v4/models', {
          headers: {
            'Authorization': `Bearer ${apiKeyToUse}`,
            'Content-Type': 'application/json',
          },
        });

        if (response.ok) {
          const data = await response.json() as { data?: Array<{ id: string }> };
          const apiModels = (data.data || [])
            .filter((model: any) => {
              const id = model.id.toLowerCase();
              // 只保留 GLM 文本生成模型
              return (id.includes('glm') || id.includes('chatglm')) && 
                     !id.includes('vision') && 
                     !id.includes('embedding') &&
                     !id.includes('cogview'); // 图像生成
            })
            .map((model: any) => ({
              id: model.id,
              name: formatModelName(model.id),
            }))
            .sort((a: any, b: any) => {
              const priority = ['glm-4-plus', 'glm-4-0520', 'glm-4', 'glm-4-air', 'glm-4-flash', 'glm-3'];
              const aIndex = priority.findIndex(p => a.id.includes(p));
              const bIndex = priority.findIndex(p => b.id.includes(p));
              if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
              if (aIndex !== -1) return -1;
              if (bIndex !== -1) return 1;
              return a.id.localeCompare(b.id);
            });
          
          models = apiModels.length > 0 ? apiModels : fallbackModels;
        } else {
          models = fallbackModels;
        }
      } catch {
        models = fallbackModels;
      }
    } else if (providerToUse === 'anthropic') {
      // Anthropic 使用 /v1/models API 动态获取
      // 文档: https://docs.anthropic.com/en/api/models-list
      // 2026-02: Claude 4.5/4.6 系列是最新版本
      const fallbackModels = [
        { id: 'claude-opus-4-6-20260210', name: 'Claude Opus 4.6 (最新旗舰)' },
        { id: 'claude-sonnet-4-5-20260115', name: 'Claude Sonnet 4.5' },
        { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4' },
        { id: 'claude-3-5-sonnet-latest', name: 'Claude 3.5 Sonnet' },
        { id: 'claude-3-5-haiku-latest', name: 'Claude 3.5 Haiku' },
        { id: 'claude-3-opus-latest', name: 'Claude 3 Opus' },
      ];
      
      try {
        const response = await fetch('https://api.anthropic.com/v1/models', {
          headers: {
            'x-api-key': apiKeyToUse,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json',
          },
        });

        if (response.ok) {
          const data = await response.json() as { data?: Array<{ id: string; display_name?: string }> };
          const apiModels = (data.data || [])
            .filter((model: any) => {
              const id = model.id.toLowerCase();
              // 只保留 Claude 对话模型
              return id.includes('claude') && !id.includes('instant');
            })
            .map((model: any) => ({
              id: model.id,
              name: model.display_name || formatModelName(model.id),
            }))
            .sort((a: any, b: any) => {
              // 最新的在前面
              const priority = ['claude-sonnet-4', 'claude-3-5-sonnet', 'claude-3-5-haiku', 'claude-3-opus', 'claude-3-sonnet', 'claude-3-haiku'];
              const aIndex = priority.findIndex(p => a.id.includes(p));
              const bIndex = priority.findIndex(p => b.id.includes(p));
              if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
              if (aIndex !== -1) return -1;
              if (bIndex !== -1) return 1;
              return b.id.localeCompare(a.id); // 降序，新版本在前
            });
          
          models = apiModels.length > 0 ? apiModels : fallbackModels;
        } else {
          models = fallbackModels;
        }
      } catch {
        models = fallbackModels;
      }
    } else if (providerToUse === 'google') {
      // Google Gemini API - 尝试动态获取，失败则使用默认列表
      // 文档: https://ai.google.dev/gemini-api/docs/models
      // 2026-02: Gemini 3 系列是最新版本
      const defaultGeminiModels = [
        // Gemini 3 系列 (最新)
        { id: 'gemini-3-pro-preview', name: 'Gemini 3 Pro (最强多模态)' },
        { id: 'gemini-3-flash-preview', name: 'Gemini 3 Flash (快速)' },
        // Gemini 2.5 系列
        { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro (高级推理)' },
        { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
        // Gemini 2.0 系列
        { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' },
        { id: 'gemini-2.0-flash-lite', name: 'Gemini 2.0 Flash Lite' },
        // Gemini 1.5 系列
        { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro' },
        { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash' },
      ];

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKeyToUse}`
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
