/**
 * API Key Validation Service
 * 
 * 支持多厂商 API 密钥的自动识别、验证和额度检查
 */

// 支持的 API 厂商
export type ApiProvider = 'google' | 'openai' | 'anthropic' | 'deepseek' | 'openrouter' | 'qwen' | 'unknown';

// API 密钥验证结果
export interface ApiKeyValidationResult {
  isValid: boolean;
  provider: ApiProvider;
  keyPrefix: string;
  error?: string;
  quotaInfo?: {
    dailyLimit?: number;
    remainingQuota?: number;
    usedQuota?: number;
    rpmLimit?: number;
    tpmLimit?: number;
  };
  supportedModels?: string[];
  defaultModel?: string;
  rawResponse?: unknown;
}

// 厂商特征模式
const PROVIDER_PATTERNS: { provider: ApiProvider; patterns: RegExp[]; prefixes: string[] }[] = [
  {
    provider: 'openai',
    patterns: [/^sk-[a-zA-Z0-9]{48,}$/, /^sk-proj-[a-zA-Z0-9\-_]{48,}$/],
    prefixes: ['sk-', 'sk-proj-'],
  },
  {
    provider: 'anthropic',
    patterns: [/^sk-ant-[a-zA-Z0-9\-]{80,}$/],
    prefixes: ['sk-ant-'],
  },
  {
    provider: 'google',
    patterns: [/^AIza[a-zA-Z0-9\-_]{35}$/],
    prefixes: ['AIza'],
  },
  {
    provider: 'deepseek',
    patterns: [/^sk-[a-f0-9]{32}$/],
    prefixes: ['sk-'],
  },
  {
    provider: 'openrouter',
    patterns: [/^sk-or-[a-zA-Z0-9\-]{40,}$/],
    prefixes: ['sk-or-'],
  },
];

/**
 * 根据密钥格式自动识别厂商
 */
export function detectProvider(apiKey: string): ApiProvider {
  const trimmedKey = apiKey.trim();
  
  // 检查 Anthropic (sk-ant-) - 需要先检查，因为也以 sk- 开头
  if (trimmedKey.startsWith('sk-ant-')) {
    return 'anthropic';
  }
  
  // 检查 OpenRouter (sk-or-)
  if (trimmedKey.startsWith('sk-or-')) {
    return 'openrouter';
  }
  
  // 检查 Google (AIza)
  if (trimmedKey.startsWith('AIza') && trimmedKey.length >= 39) {
    return 'google';
  }
  
  // 检查 OpenAI (sk- 或 sk-proj-) - 通常 48+ 位
  if (trimmedKey.startsWith('sk-proj-') || 
      (trimmedKey.startsWith('sk-') && trimmedKey.length >= 50)) {
    return 'openai';
  }
  
  // 检查 DeepSeek (sk- + 32位十六进制)
  if (trimmedKey.startsWith('sk-') && /^sk-[a-f0-9]{32}$/.test(trimmedKey)) {
    return 'deepseek';
  }
  
  // 检查千问/DashScope (sk- 开头，长度 32-45 位，不符合上述模式)
  // 千问的 API Key 格式通常是 sk-{32-40位字符}
  if (trimmedKey.startsWith('sk-') && trimmedKey.length >= 32 && trimmedKey.length <= 48) {
    return 'qwen';
  }
  
  return 'unknown';
}

/**
 * 生成密钥前缀用于显示
 */
export function generateKeyPrefix(apiKey: string): string {
  const key = apiKey.trim();
  if (key.length <= 12) {
    return '****' + key.slice(-4);
  }
  return key.slice(0, 8) + '...' + key.slice(-4);
}

/**
 * 获取厂商默认模型
 * 注意：这只是后备值，实际使用时应优先使用验证时从 API 实时获取的模型
 * 返回空字符串表示应从实时数据获取
 */
export function getDefaultModel(provider: ApiProvider): string {
  const defaults: Record<ApiProvider, string> = {
    google: '',      // 从 API 实时获取
    openai: '',      // 从 API 实时获取
    anthropic: '',   // 从 API 实时获取
    deepseek: '',    // 从 API 实时获取
    openrouter: '',  // 从 API 实时获取
    qwen: '',        // 从 API 实时获取
    unknown: '',
  };
  return defaults[provider];
}

/**
 * 获取厂商默认限制
 * 注意：这些是保守的默认估计值，实际额度取决于账户类型
 * - Google 免费版: 约 15 RPM，每天可能 50-500 次
 * - OpenAI: 根据账户等级差异很大
 * - Anthropic: 根据账户等级差异很大
 * - 千问: 免费版有一定限制，付费版按量计费
 */
export function getDefaultLimits(provider: ApiProvider): { dailyLimit: number; rpmLimit?: number; tpmLimit?: number } {
  const limits: Record<ApiProvider, { dailyLimit: number; rpmLimit?: number; tpmLimit?: number }> = {
    google: { dailyLimit: 50, rpmLimit: 15, tpmLimit: 32000 },      // 免费版保守估计
    openai: { dailyLimit: 500, rpmLimit: 60, tpmLimit: 90000 },     // 基础付费账户
    anthropic: { dailyLimit: 500, rpmLimit: 50, tpmLimit: 100000 }, // 基础付费账户
    deepseek: { dailyLimit: 500, rpmLimit: 60 },
    openrouter: { dailyLimit: 1000, rpmLimit: 200 },
    qwen: { dailyLimit: 500, rpmLimit: 60, tpmLimit: 100000 },      // 阿里云通义千问
    unknown: { dailyLimit: 100 },
  };
  return limits[provider];
}

// Google 模型信息接口
interface GoogleModelInfo {
  name: string;
  displayName: string;
  description?: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  supportedGenerationMethods?: string[];
}

/**
 * 从 API 返回的模型列表中智能选择默认模型
 * 完全基于实时返回的数据，不硬编码任何模型名称
 */
function selectBestModelFromList(models: GoogleModelInfo[]): string {
  if (models.length === 0) {
    return '';
  }
  
  // 筛选支持 generateContent 的模型
  const generativeModels = models.filter(m => 
    m.supportedGenerationMethods?.includes('generateContent')
  );
  
  if (generativeModels.length === 0) {
    // 如果没有明确支持 generateContent 的，返回第一个模型
    return models[0].name;
  }
  
  // 按 inputTokenLimit 降序排序（选择能力最强的）
  // 同时优先选择非实验性（不含 exp/preview）的稳定版本
  const sorted = [...generativeModels].sort((a, b) => {
    const aIsStable = !a.name.includes('exp') && !a.name.includes('preview');
    const bIsStable = !b.name.includes('exp') && !b.name.includes('preview');
    
    // 稳定版本优先
    if (aIsStable !== bIsStable) {
      return aIsStable ? -1 : 1;
    }
    
    // 同等稳定性下，按 token 限制排序
    return (b.inputTokenLimit || 0) - (a.inputTokenLimit || 0);
  });
  
  return sorted[0].name;
}

/**
 * 验证 Google/Gemini API 密钥
 */
async function validateGoogleApiKey(apiKey: string): Promise<ApiKeyValidationResult> {
  const keyPrefix = generateKeyPrefix(apiKey);
  
  try {
    // 使用 models.list 端点验证并获取完整模型信息
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' } }
    );
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return {
        isValid: false,
        provider: 'google',
        keyPrefix,
        error: error.error?.message || `HTTP ${response.status}`,
      };
    }
    
    const data = await response.json();
    const rawModels: GoogleModelInfo[] = data.models || [];
    
    // 处理模型信息，移除 "models/" 前缀
    const processedModels: GoogleModelInfo[] = rawModels.map(m => ({
      ...m,
      name: m.name.replace('models/', ''),
    }));
    
    // 筛选出支持文本生成的模型（排除 embedding、aqa 等）
    const textModels = processedModels.filter(m => 
      m.supportedGenerationMethods?.includes('generateContent')
    );
    
    // 提取模型名称列表
    const modelNames = textModels.map(m => m.name);
    
    // 从实时数据中选择默认模型
    const defaultModel = selectBestModelFromList(textModels);
    
    return {
      isValid: true,
      provider: 'google',
      keyPrefix,
      supportedModels: modelNames,
      defaultModel,
      quotaInfo: getDefaultLimits('google'),
      rawResponse: {
        ...data,
        // 附加处理后的模型详情，供前端展示
        modelDetails: textModels.map(m => ({
          name: m.name,
          displayName: m.displayName,
          inputTokenLimit: m.inputTokenLimit,
          outputTokenLimit: m.outputTokenLimit,
        })),
      },
    };
  } catch (error) {
    return {
      isValid: false,
      provider: 'google',
      keyPrefix,
      error: error instanceof Error ? error.message : '网络错误',
    };
  }
}

/**
 * 从模型列表中选择最佳的聊天模型（通用函数）
 */
function selectBestChatModel(models: string[], provider: string): string {
  if (models.length === 0) {
    return '';
  }
  
  // 筛选出聊天/对话相关的模型
  const chatModels = models.filter(m => {
    const lower = m.toLowerCase();
    // 排除 embedding、whisper、tts、dall-e 等非对话模型
    return !lower.includes('embedding') && 
           !lower.includes('whisper') && 
           !lower.includes('tts') && 
           !lower.includes('dall-e') &&
           !lower.includes('moderation') &&
           !lower.includes('davinci') &&
           !lower.includes('babbage') &&
           !lower.includes('curie') &&
           !lower.includes('ada');
  });
  
  if (chatModels.length === 0) {
    return models[0];
  }
  
  // 优先选择稳定版本（不含 preview/beta/exp）
  const stableModels = chatModels.filter(m => 
    !m.includes('preview') && !m.includes('beta') && !m.includes('exp')
  );
  
  // 按名称排序（通常新版本名称更大）
  const sortedModels = (stableModels.length > 0 ? stableModels : chatModels)
    .sort((a, b) => b.localeCompare(a));
  
  return sortedModels[0];
}

/**
 * 验证 OpenAI API 密钥
 */
async function validateOpenAIApiKey(apiKey: string): Promise<ApiKeyValidationResult> {
  const keyPrefix = generateKeyPrefix(apiKey);
  
  try {
    const response = await fetch('https://api.openai.com/v1/models', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return {
        isValid: false,
        provider: 'openai',
        keyPrefix,
        error: error.error?.message || `HTTP ${response.status}`,
      };
    }
    
    const data = await response.json();
    const allModels: string[] = data.data?.map((m: { id: string }) => m.id) || [];
    
    // 筛选出 GPT 系列和 o1/o3 系列模型
    const chatModels = allModels.filter((m: string) => 
      m.includes('gpt') || m.startsWith('o1') || m.startsWith('o3')
    );
    
    // 从实时获取的模型中选择默认模型
    const defaultModel = selectBestChatModel(chatModels, 'openai');
    
    return {
      isValid: true,
      provider: 'openai',
      keyPrefix,
      supportedModels: chatModels,
      defaultModel,
      quotaInfo: getDefaultLimits('openai'),
      rawResponse: {
        ...data,
        modelDetails: chatModels.map(m => ({ name: m })),
      },
    };
  } catch (error) {
    return {
      isValid: false,
      provider: 'openai',
      keyPrefix,
      error: error instanceof Error ? error.message : '网络错误',
    };
  }
}

/**
 * 验证 Anthropic API 密钥
 */
async function validateAnthropicApiKey(apiKey: string): Promise<ApiKeyValidationResult> {
  const keyPrefix = generateKeyPrefix(apiKey);
  
  try {
    // 先尝试获取模型列表（新版 API 支持）
    const modelsResponse = await fetch('https://api.anthropic.com/v1/models', {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
    });
    
    let models: string[] = [];
    let rawResponse: unknown = null;
    
    if (modelsResponse.ok) {
      const modelsData = await modelsResponse.json();
      rawResponse = modelsData;
      models = modelsData.data?.map((m: { id: string }) => m.id) || [];
    }
    
    // 如果模型列表为空，尝试验证密钥是否有效
    if (models.length === 0) {
      const verifyResponse = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'claude-3-haiku-20240307',
          max_tokens: 1,
          messages: [{ role: 'user', content: 'Hi' }],
        }),
      });
      
      if (verifyResponse.status === 401 || verifyResponse.status === 403) {
        const error = await verifyResponse.json().catch(() => ({}));
        return {
          isValid: false,
          provider: 'anthropic',
          keyPrefix,
          error: error.error?.message || 'Invalid API key',
        };
      }
      
      // 密钥有效但无法获取模型列表，返回空列表让管理员手动配置
      return {
        isValid: true,
        provider: 'anthropic',
        keyPrefix,
        supportedModels: [],
        defaultModel: '',  // 需要管理员手动选择
        quotaInfo: getDefaultLimits('anthropic'),
        rawResponse: { note: '无法获取模型列表，请在管理界面手动配置默认模型' },
      };
    }
    
    // 从实时获取的模型中选择默认模型
    const defaultModel = selectBestChatModel(models, 'anthropic');
    
    return {
      isValid: true,
      provider: 'anthropic',
      keyPrefix,
      supportedModels: models,
      defaultModel,
      quotaInfo: getDefaultLimits('anthropic'),
      rawResponse,
    };
  } catch (error) {
    return {
      isValid: false,
      provider: 'anthropic',
      keyPrefix,
      error: error instanceof Error ? error.message : '网络错误',
    };
  }
}

/**
 * 验证 DeepSeek API 密钥
 */
async function validateDeepSeekApiKey(apiKey: string): Promise<ApiKeyValidationResult> {
  const keyPrefix = generateKeyPrefix(apiKey);
  
  try {
    const response = await fetch('https://api.deepseek.com/models', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return {
        isValid: false,
        provider: 'deepseek',
        keyPrefix,
        error: error.error?.message || `HTTP ${response.status}`,
      };
    }
    
    const data = await response.json();
    const models: string[] = data.data?.map((m: { id: string }) => m.id) || [];
    
    // 从实时获取的模型中选择默认模型
    const defaultModel = selectBestChatModel(models, 'deepseek');
    
    return {
      isValid: true,
      provider: 'deepseek',
      keyPrefix,
      supportedModels: models,
      defaultModel,
      quotaInfo: getDefaultLimits('deepseek'),
      rawResponse: {
        ...data,
        modelDetails: models.map(m => ({ name: m })),
      },
    };
  } catch (error) {
    return {
      isValid: false,
      provider: 'deepseek',
      keyPrefix,
      error: error instanceof Error ? error.message : '网络错误',
    };
  }
}

/**
 * 验证 OpenRouter API 密钥
 */
async function validateOpenRouterApiKey(apiKey: string): Promise<ApiKeyValidationResult> {
  const keyPrefix = generateKeyPrefix(apiKey);
  
  try {
    // 验证密钥有效性
    const authResponse = await fetch('https://openrouter.ai/api/v1/auth/key', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!authResponse.ok) {
      return {
        isValid: false,
        provider: 'openrouter',
        keyPrefix,
        error: `HTTP ${authResponse.status}`,
      };
    }
    
    const authData = await authResponse.json();
    
    // 获取可用模型列表
    let models: string[] = [];
    let modelsData: unknown = null;
    
    try {
      const modelsResponse = await fetch('https://openrouter.ai/api/v1/models', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (modelsResponse.ok) {
        modelsData = await modelsResponse.json();
        // OpenRouter 返回的模型格式为 { data: [{ id: string, ... }] }
        models = (modelsData as { data?: Array<{ id: string }> }).data?.map(m => m.id) || [];
      }
    } catch {
      // 模型列表获取失败不影响密钥验证
    }
    
    // 从实时获取的模型中选择默认模型
    const defaultModel = models.length > 0 ? selectBestChatModel(models, 'openrouter') : '';
    
    return {
      isValid: true,
      provider: 'openrouter',
      keyPrefix,
      supportedModels: models,
      defaultModel,
      quotaInfo: {
        remainingQuota: authData.data?.limit_remaining,
        usedQuota: authData.data?.usage,
        ...getDefaultLimits('openrouter'),
      },
      rawResponse: {
        auth: authData,
        models: modelsData,
        modelDetails: models.slice(0, 100).map(m => ({ name: m })),  // 限制数量
      },
    };
  } catch (error) {
    return {
      isValid: false,
      provider: 'openrouter',
      keyPrefix,
      error: error instanceof Error ? error.message : '网络错误',
    };
  }
}

/**
 * 验证千问/DashScope API 密钥
 */
async function validateQwenApiKey(apiKey: string): Promise<ApiKeyValidationResult> {
  const keyPrefix = generateKeyPrefix(apiKey);
  
  try {
    // 使用 OpenAI 兼容模式的 models 端点验证
    const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/models', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return {
        isValid: false,
        provider: 'qwen',
        keyPrefix,
        error: error.error?.message || error.message || `HTTP ${response.status}`,
      };
    }
    
    const data = await response.json();
    const models: string[] = data.data?.map((m: { id: string }) => m.id) || [];
    
    // 过滤出对话相关的模型（排除 embedding、audio 等）
    const chatModels = models.filter((m: string) => 
      !m.includes('embedding') && 
      !m.includes('audio') && 
      !m.includes('vl') &&  // 视觉模型
      !m.includes('ocr')
    );
    
    // 从实时获取的模型中选择默认模型
    const defaultModel = selectBestChatModel(chatModels.length > 0 ? chatModels : models, 'qwen');
    
    return {
      isValid: true,
      provider: 'qwen',
      keyPrefix,
      supportedModels: chatModels.length > 0 ? chatModels : models,
      defaultModel,
      quotaInfo: getDefaultLimits('qwen'),
      rawResponse: {
        ...data,
        modelDetails: (chatModels.length > 0 ? chatModels : models).map(m => ({ name: m })),
      },
    };
  } catch (error) {
    return {
      isValid: false,
      provider: 'qwen',
      keyPrefix,
      error: error instanceof Error ? error.message : '网络错误',
    };
  }
}

/**
 * 验证 API 密钥（自动识别厂商）
 */
export async function validateApiKey(apiKey: string): Promise<ApiKeyValidationResult> {
  const trimmedKey = apiKey.trim();
  
  if (!trimmedKey) {
    return {
      isValid: false,
      provider: 'unknown',
      keyPrefix: '',
      error: 'API 密钥不能为空',
    };
  }
  
  const provider = detectProvider(trimmedKey);
  
  switch (provider) {
    case 'google':
      return validateGoogleApiKey(trimmedKey);
    case 'openai':
      return validateOpenAIApiKey(trimmedKey);
    case 'anthropic':
      return validateAnthropicApiKey(trimmedKey);
    case 'deepseek':
      return validateDeepSeekApiKey(trimmedKey);
    case 'openrouter':
      return validateOpenRouterApiKey(trimmedKey);
    case 'qwen':
      return validateQwenApiKey(trimmedKey);
    default:
      return {
        isValid: false,
        provider: 'unknown',
        keyPrefix: generateKeyPrefix(trimmedKey),
        error: '无法识别的 API 密钥格式',
      };
  }
}

/**
 * 批量验证 API 密钥
 */
export async function validateApiKeysBatch(apiKeys: string[]): Promise<ApiKeyValidationResult[]> {
  // 过滤空行和注释
  const keys = apiKeys
    .map(k => k.trim())
    .filter(k => k && !k.startsWith('#') && !k.startsWith('//'));
  
  // 并发验证，但限制并发数
  const CONCURRENCY_LIMIT = 5;
  const results: ApiKeyValidationResult[] = [];
  
  for (let i = 0; i < keys.length; i += CONCURRENCY_LIMIT) {
    const batch = keys.slice(i, i + CONCURRENCY_LIMIT);
    const batchResults = await Promise.all(batch.map(validateApiKey));
    results.push(...batchResults);
  }
  
  return results;
}

/**
 * 获取厂商显示名称
 */
export function getProviderDisplayName(provider: ApiProvider): string {
  const names: Record<ApiProvider, string> = {
    google: 'Google (Gemini)',
    openai: 'OpenAI',
    anthropic: 'Anthropic (Claude)',
    deepseek: 'DeepSeek',
    openrouter: 'OpenRouter',
    qwen: '通义千问 (Qwen)',
    unknown: '未知',
  };
  return names[provider];
}

/**
 * 获取厂商配色
 */
export function getProviderColor(provider: ApiProvider): string {
  const colors: Record<ApiProvider, string> = {
    google: 'blue',
    openai: 'green',
    anthropic: 'orange',
    deepseek: 'purple',
    openrouter: 'pink',
    qwen: 'cyan',
    unknown: 'gray',
  };
  return colors[provider];
}

/**
 * 根据指定厂商验证 API 密钥（用于手动指定厂商的情况）
 */
export async function validateApiKeyWithProvider(apiKey: string, provider: ApiProvider): Promise<ApiKeyValidationResult> {
  const trimmedKey = apiKey.trim();
  
  if (!trimmedKey) {
    return {
      isValid: false,
      provider,
      keyPrefix: '',
      error: 'API 密钥不能为空',
    };
  }
  
  switch (provider) {
    case 'google':
      return validateGoogleApiKey(trimmedKey);
    case 'openai':
      return validateOpenAIApiKey(trimmedKey);
    case 'anthropic':
      return validateAnthropicApiKey(trimmedKey);
    case 'deepseek':
      return validateDeepSeekApiKey(trimmedKey);
    case 'openrouter':
      return validateOpenRouterApiKey(trimmedKey);
    case 'qwen':
      return validateQwenApiKey(trimmedKey);
    default:
      return {
        isValid: false,
        provider: 'unknown',
        keyPrefix: generateKeyPrefix(trimmedKey),
        error: '不支持的厂商类型',
      };
  }
}
