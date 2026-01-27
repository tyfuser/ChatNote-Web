/**
 * AI Provider Service
 * 
 * Unified service for calling various AI providers
 * Supports: OpenAI, DeepSeek, Qwen (通义千问), Zhipu (智谱AI), Anthropic, Google Gemini
 */

import { prisma } from '../config/database.js';
import { config } from '../config/env.js';

// ============================================================
// Types
// ============================================================

export interface AICallOptions {
  provider: string;      // openai, deepseek, qwen, zhipu, anthropic, google, custom
  apiKey: string;
  model: string;
  baseUrl?: string;
}

// Provider base URLs
const PROVIDER_BASE_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  zhipu: 'https://open.bigmodel.cn/api/paas/v4',
};

// Default max tokens limits (conservative, used as fallback)
const DEFAULT_MAX_TOKENS: Record<string, number> = {
  openai: 4096,
  deepseek: 4096,
  qwen: 4096,
  zhipu: 4096,
  anthropic: 4096,
  google: 4096,
  custom: 4096,
};

// Model-specific max output tokens (based on official documentation)
const MODEL_MAX_OUTPUT_TOKENS: Record<string, Record<string, number>> = {
  openai: {
    'gpt-4o': 16384,
    'gpt-4o-mini': 16384,
    'gpt-4-turbo': 4096,
    'gpt-4': 8192,
    'gpt-3.5-turbo': 4096,
    default: 4096,
  },
  deepseek: {
    'deepseek-chat': 8192,
    'deepseek-coder': 8192,
    default: 8192,
  },
  qwen: {
    'qwen-turbo': 8192,
    'qwen-plus': 8192,
    'qwen-max': 8192,
    'qwen-max-longcontext': 16384,
    'qwen-turbo-latest': 8192,
    'qwen-plus-latest': 8192,
    'qwen-max-latest': 8192,
    default: 8192,
  },
  zhipu: {
    'glm-4-flash': 4096,
    'glm-4-air': 4096,
    'glm-4': 4096,
    'glm-4-plus': 4096,
    'glm-4-long': 4096,
    'glm-3-turbo': 4096,
    default: 4096,
  },
  anthropic: {
    'claude-3-opus': 4096,
    'claude-3-sonnet': 4096,
    'claude-3-haiku': 4096,
    'claude-3-5-sonnet': 8192,
    'claude-3-5-haiku': 8192,
    default: 4096,
  },
  google: {
    'gemini-2.0-flash': 8192,
    'gemini-1.5-pro': 8192,
    'gemini-1.5-flash': 8192,
    'gemini-pro': 8192,
    default: 8192,
  },
};

/**
 * Get the max output tokens for a specific provider/model combination
 */
export function getModelMaxOutputTokens(provider: string, model: string): number {
  const providerLimits = MODEL_MAX_OUTPUT_TOKENS[provider];
  if (!providerLimits) {
    return DEFAULT_MAX_TOKENS[provider] || 4096;
  }
  
  // Try exact match first
  if (providerLimits[model]) {
    return providerLimits[model];
  }
  
  // Try partial match (for model variants)
  for (const [modelPattern, limit] of Object.entries(providerLimits)) {
    if (modelPattern !== 'default' && model.includes(modelPattern)) {
      return limit;
    }
  }
  
  return providerLimits.default || DEFAULT_MAX_TOKENS[provider] || 4096;
}

// Parse max_tokens error message to extract the valid range
function parseMaxTokensError(errorMessage: string): number | null {
  // Match patterns like "valid range of max_tokens is [1, 8192]"
  const match = errorMessage.match(/max_tokens.*?\[[\d,\s]*(\d+)\]/i);
  if (match) {
    return parseInt(match[1], 10);
  }
  return null;
}

export interface AISettings {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  selectedModel?: string;
}

// ============================================================
// Provider-specific implementations
// ============================================================

/**
 * Call OpenAI-compatible API (OpenAI, DeepSeek, Qwen, Zhipu, custom)
 * Automatically handles max_tokens limits by catching errors and retrying
 */
async function callOpenAICompatible(
  options: AICallOptions,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 4000,
  retryCount: number = 0
): Promise<string> {
  const baseUrl = options.baseUrl || PROVIDER_BASE_URLS[options.provider] || PROVIDER_BASE_URLS.openai;
  
  // Get actual model limit and apply it immediately (not just on retry)
  const modelLimit = getModelMaxOutputTokens(options.provider, options.model);
  const effectiveMaxTokens = Math.min(maxTokens, modelLimit);
  
  console.log(`[AI] Calling ${options.provider}/${options.model}, requested: ${maxTokens}, limit: ${modelLimit}, effective: ${effectiveMaxTokens}`);

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      model: options.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: effectiveMaxTokens,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    const errorMessage = error.error?.message || `API error: ${response.status}`;
    
    // Check if it's a max_tokens error and we haven't retried yet
    if (retryCount < 1 && errorMessage.toLowerCase().includes('max_tokens')) {
      const validMax = parseMaxTokensError(errorMessage);
      const retryTokens = validMax ? Math.min(maxTokens, validMax) : Math.floor(modelLimit * 0.8);
      console.log(`[AI] max_tokens error, retrying with ${retryTokens} tokens (parsed limit: ${validMax})`);
      return callOpenAICompatible(options, systemPrompt, userPrompt, retryTokens, retryCount + 1);
    }
    
    throw new Error(errorMessage);
  }

  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content || '';
}

/**
 * Call OpenAI-compatible API with conversation history
 */
async function callOpenAICompatibleWithHistory(
  options: AICallOptions,
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string,
  maxTokens: number = 1000,
  retryCount: number = 0
): Promise<string> {
  const baseUrl = options.baseUrl || PROVIDER_BASE_URLS[options.provider] || PROVIDER_BASE_URLS.openai;
  
  // Get actual model limit and apply it immediately
  const modelLimit = getModelMaxOutputTokens(options.provider, options.model);
  const effectiveMaxTokens = Math.min(maxTokens, modelLimit);

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: userMessage },
  ];

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      model: options.model,
      messages,
      max_tokens: effectiveMaxTokens,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    const errorMessage = error.error?.message || `API error: ${response.status}`;
    
    if (retryCount < 1 && errorMessage.toLowerCase().includes('max_tokens')) {
      const validMax = parseMaxTokensError(errorMessage);
      const retryTokens = validMax ? Math.min(maxTokens, validMax) : Math.floor(modelLimit * 0.8);
      console.log(`[AI] max_tokens error in chat, retrying with ${retryTokens} tokens (parsed limit: ${validMax})`);
      return callOpenAICompatibleWithHistory(options, systemPrompt, history, userMessage, retryTokens, retryCount + 1);
    }
    
    throw new Error(errorMessage);
  }

  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content || '';
}

/**
 * Call Anthropic Claude API
 */
async function callAnthropic(
  options: AICallOptions,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 4000
): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': options.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: options.model,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(error.error?.message || `Anthropic API error: ${response.status}`);
  }

  const data = await response.json() as { content?: Array<{ text?: string }> };
  return data.content?.[0]?.text || '';
}

/**
 * Call Google Gemini API
 */
async function callGemini(
  options: AICallOptions,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 4000
): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${options.model}:generateContent?key=${options.apiKey}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: `${systemPrompt}\n\n${userPrompt}` }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: maxTokens,
        },
      }),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(error.error?.message || `Gemini API error: ${response.status}`);
  }

  const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

/**
 * Call Google Gemini API with streaming (single turn)
 * Returns an async generator that yields content chunks
 */
async function* callGeminiStream(
  options: AICallOptions,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 4000
): AsyncGenerator<string, void, unknown> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${options.model}:streamGenerateContent?alt=sse&key=${options.apiKey}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: `${systemPrompt}\n\n${userPrompt}` }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: maxTokens,
        },
      }),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(error.error?.message || `Gemini API error: ${response.status}`);
  }

  if (!response.body) {
    throw new Error('Response body is null');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;
        
        const data = trimmedLine.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data) as {
            candidates?: Array<{
              content?: {
                parts?: Array<{ text?: string }>;
              };
            }>;
          };
          const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            yield text;
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Call Google Gemini API with streaming and conversation history
 * Returns an async generator that yields content chunks
 */
async function* callGeminiWithHistoryStream(
  options: AICallOptions,
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string,
  maxTokens: number = 1000
): AsyncGenerator<string, void, unknown> {
  // Build contents array with history
  // Gemini uses 'user' and 'model' roles
  const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];
  
  // Add system prompt as first user message if provided
  if (systemPrompt) {
    contents.push({
      role: 'user',
      parts: [{ text: `System instructions: ${systemPrompt}` }]
    });
    contents.push({
      role: 'model',
      parts: [{ text: 'Understood. I will follow these instructions.' }]
    });
  }
  
  // Add conversation history
  for (const msg of history) {
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }]
    });
  }
  
  // Add current user message
  contents.push({
    role: 'user',
    parts: [{ text: userMessage }]
  });

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${options.model}:streamGenerateContent?alt=sse&key=${options.apiKey}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: maxTokens,
        },
      }),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(error.error?.message || `Gemini API error: ${response.status}`);
  }

  if (!response.body) {
    throw new Error('Response body is null');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;
        
        const data = trimmedLine.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data) as {
            candidates?: Array<{
              content?: {
                parts?: Array<{ text?: string }>;
              };
            }>;
          };
          const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            yield text;
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

// ============================================================
// Main API
// ============================================================

/**
 * Call AI with the specified options
 */
export async function callAI(
  options: AICallOptions,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 4000
): Promise<string> {
  const { provider } = options;

  if (!options.apiKey) {
    throw new Error('API Key 未配置');
  }

  if (!options.model) {
    throw new Error('模型未指定');
  }

  switch (provider) {
    case 'openai':
    case 'deepseek':
    case 'qwen':      // 通义千问 (DashScope OpenAI-compatible)
    case 'zhipu':     // 智谱 AI (GLM OpenAI-compatible)
    case 'custom':
      return callOpenAICompatible(options, systemPrompt, userPrompt, maxTokens);
    
    case 'anthropic':
      return callAnthropic(options, systemPrompt, userPrompt, maxTokens);
    
    case 'google':
      return callGemini(options, systemPrompt, userPrompt, maxTokens);
    
    default:
      // Try OpenAI-compatible as fallback
      return callOpenAICompatible(options, systemPrompt, userPrompt, maxTokens);
  }
}

/**
 * Call AI with conversation history (for chat)
 */
export async function callAIWithHistory(
  options: AICallOptions,
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string,
  maxTokens: number = 1000
): Promise<string> {
  const { provider } = options;

  if (!options.apiKey) {
    throw new Error('API Key 未配置');
  }

  if (!options.model) {
    throw new Error('模型未指定');
  }

  // For OpenAI-compatible APIs (including Qwen and Zhipu)
  if (provider === 'openai' || provider === 'deepseek' || provider === 'qwen' || provider === 'zhipu' || provider === 'custom') {
    return callOpenAICompatibleWithHistory(options, systemPrompt, history, userMessage, maxTokens);
  }

  // For Anthropic
  if (provider === 'anthropic') {
    const messages = [
      ...history,
      { role: 'user' as const, content: userMessage },
    ];

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': options.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: options.model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
      throw new Error(error.error?.message || `Anthropic API error: ${response.status}`);
    }

    const data = await response.json() as { content?: Array<{ text?: string }> };
    return data.content?.[0]?.text || '';
  }

  // For Gemini (doesn't support chat history well, concatenate)
  if (provider === 'google') {
    const historyText = history.map(m => 
      `${m.role === 'user' ? '用户' : 'AI'}: ${m.content}`
    ).join('\n\n');
    
    const fullPrompt = historyText 
      ? `${historyText}\n\n用户: ${userMessage}`
      : userMessage;

    return callGemini(options, systemPrompt, fullPrompt);
  }

  // Fallback to OpenAI-compatible
  return callAIWithHistory(
    { ...options, provider: 'openai' },
    systemPrompt,
    history,
    userMessage,
    maxTokens
  );
}

// ============================================================
// Streaming API
// ============================================================

/**
 * Call OpenAI-compatible API with streaming (single turn, no history)
 * Returns an async generator that yields content chunks
 */
async function* callOpenAICompatibleStream(
  options: AICallOptions,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 4000
): AsyncGenerator<string, void, unknown> {
  const baseUrl = options.baseUrl || PROVIDER_BASE_URLS[options.provider] || PROVIDER_BASE_URLS.openai;
  
  const modelLimit = getModelMaxOutputTokens(options.provider, options.model);
  const effectiveMaxTokens = Math.min(maxTokens, modelLimit);

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      model: options.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: effectiveMaxTokens,
      temperature: 0.7,
      stream: true,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(error.error?.message || `API error: ${response.status}`);
  }

  if (!response.body) {
    throw new Error('Response body is null');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;
        
        const data = trimmedLine.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data) as {
            choices?: Array<{
              delta?: { content?: string };
            }>;
          };
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            yield content;
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Call Anthropic Claude API with streaming (single turn)
 */
async function* callAnthropicStream(
  options: AICallOptions,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 4000
): AsyncGenerator<string, void, unknown> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': options.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: options.model,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [
        { role: 'user', content: userPrompt },
      ],
      stream: true,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(error.error?.message || `Anthropic API error: ${response.status}`);
  }

  if (!response.body) {
    throw new Error('Response body is null');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;
        
        const data = trimmedLine.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data) as {
            type?: string;
            delta?: { text?: string };
          };
          if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
            yield parsed.delta.text;
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Call AI with streaming (single turn, no history)
 * Returns an async generator that yields content chunks
 */
export async function* callAIStream(
  options: AICallOptions,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 4000
): AsyncGenerator<string, void, unknown> {
  const { provider } = options;

  if (!options.apiKey) {
    throw new Error('API Key 未配置');
  }

  if (!options.model) {
    throw new Error('模型未指定');
  }

  // For OpenAI-compatible APIs
  if (provider === 'openai' || provider === 'deepseek' || provider === 'qwen' || provider === 'zhipu' || provider === 'custom') {
    yield* callOpenAICompatibleStream(options, systemPrompt, userPrompt, maxTokens);
    return;
  }

  // For Anthropic
  if (provider === 'anthropic') {
    yield* callAnthropicStream(options, systemPrompt, userPrompt, maxTokens);
    return;
  }

  // For Google Gemini - use streaming API
  if (provider === 'google') {
    yield* callGeminiStream(options, systemPrompt, userPrompt, maxTokens);
    return;
  }

  // Fallback to OpenAI-compatible streaming
  yield* callOpenAICompatibleStream(
    { ...options, provider: 'openai' },
    systemPrompt,
    userPrompt,
    maxTokens
  );
}

/**
 * Call OpenAI-compatible API with streaming (for chat)
 * Returns an async generator that yields content chunks
 */
export async function* callOpenAICompatibleWithHistoryStream(
  options: AICallOptions,
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string,
  maxTokens: number = 1000
): AsyncGenerator<string, void, unknown> {
  const baseUrl = options.baseUrl || PROVIDER_BASE_URLS[options.provider] || PROVIDER_BASE_URLS.openai;
  
  const modelLimit = getModelMaxOutputTokens(options.provider, options.model);
  const effectiveMaxTokens = Math.min(maxTokens, modelLimit);

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: userMessage },
  ];

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      model: options.model,
      messages,
      max_tokens: effectiveMaxTokens,
      temperature: 0.7,
      stream: true,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(error.error?.message || `API error: ${response.status}`);
  }

  if (!response.body) {
    throw new Error('Response body is null');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;
        
        const data = trimmedLine.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data) as {
            choices?: Array<{
              delta?: { content?: string };
            }>;
          };
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            yield content;
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Call Anthropic Claude API with streaming
 */
export async function* callAnthropicWithHistoryStream(
  options: AICallOptions,
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string,
  maxTokens: number = 1000
): AsyncGenerator<string, void, unknown> {
  const messages = [
    ...history,
    { role: 'user' as const, content: userMessage },
  ];

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': options.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: options.model,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages,
      stream: true,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(error.error?.message || `Anthropic API error: ${response.status}`);
  }

  if (!response.body) {
    throw new Error('Response body is null');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;
        
        const data = trimmedLine.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data) as {
            type?: string;
            delta?: { text?: string };
          };
          if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
            yield parsed.delta.text;
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Call AI with conversation history using streaming
 * Returns an async generator that yields content chunks
 */
export async function* callAIWithHistoryStream(
  options: AICallOptions,
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string,
  maxTokens: number = 1000
): AsyncGenerator<string, void, unknown> {
  const { provider } = options;

  if (!options.apiKey) {
    throw new Error('API Key 未配置');
  }

  if (!options.model) {
    throw new Error('模型未指定');
  }

  // For OpenAI-compatible APIs
  if (provider === 'openai' || provider === 'deepseek' || provider === 'qwen' || provider === 'zhipu' || provider === 'custom') {
    yield* callOpenAICompatibleWithHistoryStream(options, systemPrompt, history, userMessage, maxTokens);
    return;
  }

  // For Anthropic
  if (provider === 'anthropic') {
    yield* callAnthropicWithHistoryStream(options, systemPrompt, history, userMessage, maxTokens);
    return;
  }

  // For Google Gemini - use streaming API
  if (provider === 'google') {
    yield* callGeminiWithHistoryStream(options, systemPrompt, history, userMessage, maxTokens);
    return;
  }

  // Fallback to OpenAI-compatible streaming
  yield* callOpenAICompatibleWithHistoryStream(
    { ...options, provider: 'openai' },
    systemPrompt,
    history,
    userMessage,
    maxTokens
  );
}

/**
 * Get user's AI settings from database
 */
export async function getUserAISettings(userId: string): Promise<AISettings | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { aiSettings: true },
  });

  if (!user?.aiSettings) {
    return null;
  }

  return user.aiSettings as unknown as AISettings;
}

/**
 * Get AI options - prioritize user settings, fall back to system config
 */
export async function getAIOptions(
  userId: string,
  overrides?: Partial<AICallOptions>
): Promise<AICallOptions> {
  // If all required fields are provided in overrides, use them
  if (overrides?.provider && overrides?.apiKey && overrides?.model) {
    return {
      provider: overrides.provider,
      apiKey: overrides.apiKey,
      model: overrides.model,
      baseUrl: overrides.baseUrl,
    };
  }

  // Try to get user settings
  const userSettings = await getUserAISettings(userId);

  if (userSettings?.apiKey && userSettings?.selectedModel) {
    return {
      provider: overrides?.provider || userSettings.provider || 'openai',
      apiKey: overrides?.apiKey || userSettings.apiKey,
      model: overrides?.model || userSettings.selectedModel,
      baseUrl: overrides?.baseUrl || userSettings.baseUrl,
    };
  }

  // Fall back to system config
  if (config.openai.apiKey) {
    return {
      provider: 'openai',
      apiKey: config.openai.apiKey,
      model: 'gpt-4o-mini',
    };
  }

  throw new Error('AI 服务未配置。请在设置中配置 API Key，或联系管理员。');
}
