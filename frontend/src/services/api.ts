import axios, { AxiosError } from 'axios';
import type { ApiResponse } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

// Create axios instance
export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle errors
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse<unknown>>) => {
    // Handle 401 - unauthorized
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      // Redirect to login if not already there
      if (window.location.pathname !== '/auth') {
        window.location.href = '/auth';
      }
    }
    
    // Extract error message
    const message = error.response?.data?.error || error.message || '请求失败';
    
    return Promise.reject(new Error(message));
  }
);

// ============================================================
// Auth API
// ============================================================

export const authApi = {
  register: (data: { email: string; password: string; name: string; inviteCode?: string }) =>
    api.post('/auth/register', data),
  
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  
  getMe: () => api.get('/auth/me'),
  
  updateProfile: (data: { name?: string; avatar?: string; bio?: string }) =>
    api.put('/auth/me', data),
  
  refresh: () => api.post('/auth/refresh'),
  
  getApiStatus: () => api.get('/auth/api-status'),
  
  requestApiSwitch: () => api.post('/auth/switch-api'),
};

// ============================================================
// Category API
// ============================================================

export const categoryApi = {
  getAll: () => api.get('/categories'),
  
  getOne: (id: string) => api.get(`/categories/${id}`),
  
  create: (data: { name: string; color: string; description?: string; icon?: string }) =>
    api.post('/categories', data),
  
  update: (id: string, data: Partial<{ name: string; color: string; description: string; icon: string }>) =>
    api.put(`/categories/${id}`, data),
  
  delete: (id: string) => api.delete(`/categories/${id}`),
};

// ============================================================
// Conversation API
// ============================================================

export const conversationApi = {
  getAll: (params?: { page?: number; limit?: number; categoryId?: string; platform?: string; search?: string; includeMessages?: boolean; uncategorized?: boolean }) =>
    api.get('/conversations', { params }),
  
  getOne: (id: string) => api.get(`/conversations/${id}`),
  
  create: (data: { title: string; platform: string; messages: Array<{ role: string; content: string }> }) =>
    api.post('/conversations', data),
  
  update: (id: string, data: { title?: string; note?: string; categoryId?: string | null }) =>
    api.put(`/conversations/${id}`, data),
  
  delete: (id: string) => api.delete(`/conversations/${id}`),
  
  sync: (conversations: unknown[]) => api.post('/conversations/sync', { conversations }),
  
  download: (since?: string) => api.get('/conversations/download', { params: { since } }),
  
  // Conversation editing API (for mindmap preparation)
  setMeaningful: (id: string, meaningful: boolean) =>
    api.patch(`/conversations/${id}/meaningful`, { meaningful }),
  
  setAnnotation: (id: string, annotation: string) =>
    api.put(`/conversations/${id}/annotation`, { annotation }),
  
  updateMessage: (conversationId: string, messageId: string, content: string) =>
    api.put(`/conversations/${conversationId}/messages/${messageId}`, { content }),
  
  deleteMessage: (conversationId: string, messageId: string) =>
    api.delete(`/conversations/${conversationId}/messages/${messageId}`),
  
  setMessageExcluded: (conversationId: string, messageId: string, excluded: boolean) =>
    api.patch(`/conversations/${conversationId}/messages/${messageId}/excluded`, { excluded }),
};

// ============================================================
// Card API
// ============================================================

export const cardApi = {
  getAll: (params?: { page?: number; limit?: number; categoryId?: string; folderId?: string; unfiled?: boolean; search?: string }) =>
    api.get('/cards', { params }),
  
  getDue: (params?: { categoryId?: string; folderId?: string; limit?: number }) =>
    api.get('/cards/due', { params }),
  
  getStats: () => api.get('/cards/stats'),
  
  getOne: (id: string) => api.get(`/cards/${id}`),
  
  getByCategory: (categoryId: string) =>
    api.get(`/cards/category/${categoryId}`),
  
  getByNote: (noteId: string) =>
    api.get(`/cards/note/${noteId}`),
  
  create: (data: { front: string; back: string; categoryId?: string; folderId?: string; sourceType?: string; sourceId?: string }) =>
    api.post('/cards', data),
  
  batchSave: (data: { categoryId: string; generatedNoteId: string; cards: Array<{ title: string; content: string; tags: string[]; conversationIds: string[] }> }) =>
    api.post('/cards/batch', data),
  
  update: (id: string, data: { front?: string; back?: string; categoryId?: string | null; folderId?: string | null; tags?: string[] }) =>
    api.put(`/cards/${id}`, data),
  
  review: (id: string, quality: number) =>
    api.post(`/cards/${id}/review`, { quality }),
  
  delete: (id: string) => api.delete(`/cards/${id}`),
  
  generate: (conversationId: string, categoryId?: string) =>
    api.post('/cards/generate', { conversationId, categoryId }),
};

// ============================================================
// Folder API
// ============================================================

export const folderApi = {
  getAll: (params?: { categoryId?: string }) =>
    api.get('/folders', { params }),
  
  getOne: (id: string) => api.get(`/folders/${id}`),
  
  create: (data: { name: string; categoryId: string; color?: string; icon?: string }) =>
    api.post('/folders', data),
  
  update: (id: string, data: { name?: string; color?: string; icon?: string; reviewStatus?: 'normal' | 'paused' | 'focused' }) =>
    api.put(`/folders/${id}`, data),
  
  delete: (id: string) => api.delete(`/folders/${id}`),
  
  moveCards: (folderId: string, cardIds: string[]) =>
    api.post(`/folders/${folderId}/cards`, { cardIds }),
  
  reorder: (folderIds: string[]) =>
    api.put('/folders/reorder', { folderIds }),
};

// ============================================================
// Share API
// ============================================================

export const shareApi = {
  getPublic: (params?: { page?: number; limit?: number; type?: string; sort?: string }) =>
    api.get('/shares', { params }),
  
  getMy: (params?: { page?: number; limit?: number }) =>
    api.get('/shares/my', { params }),
  
  getFavorites: (params?: { page?: number; limit?: number }) =>
    api.get('/shares/favorites', { params }),
  
  getOne: (id: string) => api.get(`/shares/${id}`),
  
  create: (data: { type: string; contentId: string; title: string; description?: string; isPublic?: boolean }) =>
    api.post('/shares', data),
  
  update: (id: string, data: { title?: string; description?: string; isPublic?: boolean }) =>
    api.put(`/shares/${id}`, data),
  
  delete: (id: string) => api.delete(`/shares/${id}`),
  
  toggleLike: (id: string) => api.post(`/shares/${id}/like`),
  
  toggleFavorite: (id: string) => api.post(`/shares/${id}/favorite`),
  
  addComment: (id: string, content: string, parentId?: string) =>
    api.post(`/shares/${id}/comments`, { content, parentId }),
  
  deleteComment: (shareId: string, commentId: string) =>
    api.delete(`/shares/${shareId}/comments/${commentId}`),
};

// ============================================================
// AI API
// ============================================================

// SSE event types for streaming chat
export interface ChatStreamEvent {
  type: 'content' | 'references' | 'done' | 'error';
  content?: string;
  references?: Array<{
    conversationId: string;
    conversationTitle: string;
    snippet: string;
  }>;
  messageId?: string;
  error?: string;
}

export const aiApi = {
  getSessions: () => api.get('/ai/sessions'),
  
  getSession: (id: string) => api.get(`/ai/sessions/${id}`),
  
  getSessionsByCategory: (categoryId: string) =>
    api.get(`/ai/sessions/category/${categoryId}`),
  
  createSession: (categoryIds: string[], title?: string) =>
    api.post('/ai/sessions', { categoryIds, title }),
  
  updateSession: (id: string, data: { title?: string }) =>
    api.patch(`/ai/sessions/${id}`, data),
  
  chat: (sessionId: string, message: string, aiConfig?: { provider?: string; model?: string }) =>
    api.post(`/ai/sessions/${sessionId}/chat`, { message, categoryIds: [], ...aiConfig }),
  
  /**
   * Streaming chat using Server-Sent Events (SSE)
   * Returns an AbortController to allow canceling the stream
   */
  chatStream: (
    sessionId: string,
    message: string,
    callbacks: {
      onContent: (content: string) => void;
      onReferences?: (references: ChatStreamEvent['references']) => void;
      onDone: (messageId?: string) => void;
      onError: (error: string) => void;
    },
    aiConfig?: { provider?: string; model?: string }
  ): AbortController => {
    const abortController = new AbortController();
    const token = localStorage.getItem('token');
    
    fetch(`${API_BASE_URL}/ai/sessions/${sessionId}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
      },
      body: JSON.stringify({ message, categoryIds: [], ...aiConfig }),
      signal: abortController.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || `HTTP error: ${response.status}`);
        }
        
        if (!response.body) {
          throw new Error('Response body is null');
        }
        
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        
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
              const event = JSON.parse(data) as ChatStreamEvent;
              
              switch (event.type) {
                case 'content':
                  if (event.content) {
                    callbacks.onContent(event.content);
                  }
                  break;
                case 'references':
                  if (callbacks.onReferences && event.references) {
                    callbacks.onReferences(event.references);
                  }
                  break;
                case 'done':
                  callbacks.onDone(event.messageId);
                  break;
                case 'error':
                  callbacks.onError(event.error || '未知错误');
                  break;
              }
            } catch {
              // Skip invalid JSON
            }
          }
        }
      })
      .catch((error) => {
        if (error.name === 'AbortError') {
          // User cancelled, don't treat as error
          callbacks.onDone();
        } else {
          callbacks.onError(error.message || '请求失败');
        }
      });
    
    return abortController;
  },
  
  deleteSession: (id: string) => api.delete(`/ai/sessions/${id}`),
  
  clearSession: (id: string) => api.post(`/ai/sessions/${id}/clear`),
  
  quickAsk: (message: string, categoryIds: string[], aiConfig?: { provider?: string; model?: string }) =>
    api.post('/ai/ask', { message, categoryIds, ...aiConfig }),
};

// ============================================================
// Settings API
// ============================================================

export const settingsApi = {
  getAISettings: () => api.get('/settings/ai'),
  
  getFullAISettings: () => api.get('/settings/ai/full'),
  
  updateAISettings: (data: {
    provider?: string;
    apiKey?: string;
    baseUrl?: string;
    selectedModel?: string;
  }) => api.put('/settings/ai', data),
  
  fetchModels: (data: {
    provider: string;
    apiKey?: string;
    baseUrl?: string;
    useBetaKey?: boolean;  // 内测用户使用分配的密钥
    useOwnKey?: boolean;   // 用户使用自己的密钥（不受模型限制）
  }) => api.post('/settings/ai/models', data),
  
  deleteAISettings: () => api.delete('/settings/ai'),
};

// ============================================================
// Generated Notes API
// ============================================================

// SSE event types for streaming note generation
export interface NoteStreamEvent {
  type: 'chunk' | 'mindmap_done' | 'cards' | 'done' | 'error';
  content?: string;         // For 'chunk' events
  markdown?: string;        // For 'mindmap_done' event (full markdown)
  cards?: Array<{           // For 'cards' event
    title: string;
    content: string;
    tags: string[];
    conversationIds: string[];
  }>;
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

export const generatedNoteApi = {
  getAll: (params?: { page?: number; limit?: number; categoryId?: string }) =>
    api.get('/notes/generated', { params }),
  
  getOne: (id: string) => api.get(`/notes/generated/${id}`),
  
  getLatestByCategory: (categoryId: string) =>
    api.get(`/notes/generated/category/${categoryId}`),
  
  create: (data: {
    categoryId: string;
    categoryName: string;
    markdown: string;
    conversationCount: number;
    provider: string;
    model: string;
    externalId?: string;
  }) => api.post('/notes/generated', data),
  
  generate: (categoryId: string, aiConfig?: { provider?: string; model?: string }) =>
    api.post('/notes/generate', { categoryId, ...aiConfig }),
  
  /**
   * Streaming note generation using Server-Sent Events (SSE)
   * Returns an AbortController to allow canceling the stream
   */
  generateStream: (
    categoryId: string,
    callbacks: {
      onChunk: (content: string) => void;
      onMindmapDone?: (markdown: string) => void;
      onCards?: (cards: NoteStreamEvent['cards']) => void;
      onDone: (data: { noteId?: string; conversations?: NoteStreamEvent['conversations']; provider?: string; model?: string }) => void;
      onError: (error: string) => void;
    },
    aiConfig?: { provider?: string; model?: string }
  ): AbortController => {
    const abortController = new AbortController();
    const token = localStorage.getItem('token');
    
    fetch(`${API_BASE_URL}/notes/generate/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
      },
      body: JSON.stringify({ categoryId, ...aiConfig }),
      signal: abortController.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || `HTTP error: ${response.status}`);
        }
        
        if (!response.body) {
          throw new Error('Response body is null');
        }
        
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        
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
              const event = JSON.parse(data) as NoteStreamEvent;
              
              switch (event.type) {
                case 'chunk':
                  if (event.content) {
                    callbacks.onChunk(event.content);
                  }
                  break;
                case 'mindmap_done':
                  if (callbacks.onMindmapDone && event.markdown) {
                    callbacks.onMindmapDone(event.markdown);
                  }
                  break;
                case 'cards':
                  if (callbacks.onCards && event.cards) {
                    callbacks.onCards(event.cards);
                  }
                  break;
                case 'done':
                  callbacks.onDone({
                    noteId: event.noteId,
                    conversations: event.conversations,
                    provider: event.provider,
                    model: event.model,
                  });
                  break;
                case 'error':
                  callbacks.onError(event.error || '未知错误');
                  break;
              }
            } catch {
              // Skip invalid JSON
            }
          }
        }
      })
      .catch((error) => {
        if (error.name === 'AbortError') {
          // User cancelled
          callbacks.onDone({});
        } else {
          callbacks.onError(error.message || '请求失败');
        }
      });
    
    return abortController;
  },
  
  update: (id: string, data: { markdown?: string; categoryName?: string }) =>
    api.put(`/notes/generated/${id}`, data),
  
  delete: (id: string) => api.delete(`/notes/generated/${id}`),
};

// ============================================================
// Community Posts API
// ============================================================

export const postApi = {
  getAll: (params?: { page?: number; limit?: number; sort?: string; tag?: string; userId?: string }) =>
    api.get('/posts', { params }),
  
  getOne: (id: string) => api.get(`/posts/${id}`),
  
  getMy: (params?: { page?: number; limit?: number }) =>
    api.get('/posts/my', { params }),
  
  getFavorites: (params?: { page?: number; limit?: number }) =>
    api.get('/posts/favorites', { params }),
  
  getPopularTags: (limit?: number) =>
    api.get('/posts/tags/popular', { params: { limit } }),
  
  create: (data: {
    title: string;
    content: string;
    isPublic?: boolean;
    allowFork?: boolean;
    tags?: string[];
    noteIds?: string[];
    cardIds?: string[];
  }) => api.post('/posts', data),
  
  update: (id: string, data: {
    title?: string;
    content?: string;
    isPublic?: boolean;
    allowFork?: boolean;
    tags?: string[];
    noteIds?: string[];
    cardIds?: string[];
  }) => api.put(`/posts/${id}`, data),
  
  delete: (id: string) => api.delete(`/posts/${id}`),
  
  toggleLike: (id: string) => api.post(`/posts/${id}/like`),
  
  toggleFavorite: (id: string) => api.post(`/posts/${id}/favorite`),
  
  addComment: (id: string, content: string, parentId?: string) =>
    api.post(`/posts/${id}/comments`, { content, parentId }),
  
  deleteComment: (postId: string, commentId: string) =>
    api.delete(`/posts/${postId}/comments/${commentId}`),
  
  suggestTitle: (data: { content?: string; noteIds?: string[]; cardIds?: string[] }) =>
    api.post('/posts/suggest-title', data),
};

// ============================================================
// Fork API
// ============================================================

export const forkApi = {
  forkNote: (postId: string, noteId: string, categoryId?: string) =>
    api.post(`/posts/${postId}/fork/note/${noteId}`, { categoryId }),
  
  forkCard: (postId: string, cardId: string, categoryId?: string) =>
    api.post(`/posts/${postId}/fork/card/${cardId}`, { categoryId }),
  
  forkCategory: (postId: string, sourceCategoryId: string, targetCategoryId?: string) =>
    api.post(`/posts/${postId}/fork/category/${sourceCategoryId}`, { targetCategoryId }),
  
  batchFork: (postId: string, data: { 
    noteIds?: string[]; 
    cardIds?: string[]; 
    categoryIds?: (string | null)[];
    categoryId?: string;
  }) =>
    api.post(`/posts/${postId}/fork`, data),
  
  getMyForks: (params?: { page?: number; limit?: number }) =>
    api.get('/forks', { params }),
};

// ============================================================
// Document API
// ============================================================

export interface DocumentTask {
  id: string;
  userId: string;
  fileName: string;
  fileType: string;
  filePath: string;
  fileSize?: number;
  totalPages: number;
  currentPage: number;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  error?: string;
  conversationId?: string;
  categoryId?: string;
  aiProvider?: string;
  aiModel?: string;
  isBilingual: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface DocumentUploadOptions {
  categoryId?: string;
  isBilingual?: boolean;
  aiProvider?: string;
  aiModel?: string;
}

export const documentApi = {
  /**
   * Upload a document for processing
   */
  upload: (file: File, options: DocumentUploadOptions = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (options.categoryId) formData.append('categoryId', options.categoryId);
    if (options.isBilingual !== undefined) formData.append('isBilingual', String(options.isBilingual));
    if (options.aiProvider) formData.append('aiProvider', options.aiProvider);
    if (options.aiModel) formData.append('aiModel', options.aiModel);
    
    return api.post('/document/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000, // 60 seconds for upload
    });
  },
  
  /**
   * Get all tasks for current user
   */
  getTasks: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get('/document/tasks', { params }),
  
  /**
   * Get single task by ID
   */
  getTask: (taskId: string) =>
    api.get(`/document/tasks/${taskId}`),
  
  /**
   * Get file URL for a task
   */
  getFileUrl: (taskId: string) =>
    `${API_BASE_URL}/document/tasks/${taskId}/file`,
  
  /**
   * Cancel a processing task
   */
  cancelTask: (taskId: string) =>
    api.post(`/document/tasks/${taskId}/cancel`),
  
  /**
   * Retry a failed task
   */
  retryTask: (taskId: string) =>
    api.post(`/document/tasks/${taskId}/retry`),
  
  /**
   * Delete a completed/failed task
   */
  deleteTask: (taskId: string) =>
    api.delete(`/document/tasks/${taskId}`),
  
  /**
   * Stream task progress using SSE (fallback for WebSocket)
   */
  streamTask: (
    taskId: string,
    callbacks: {
      onProgress: (data: { currentPage: number; totalPages: number; status: string }) => void;
      onDone: (data: { status: string; conversationId?: string; error?: string }) => void;
      onError: (error: string) => void;
    }
  ): (() => void) => {
    const token = localStorage.getItem('token');
    
    const eventSource = new EventSource(
      `${API_BASE_URL}/document/tasks/${taskId}/stream?token=${token}`
    );
    
    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === 'progress' || data.type === 'status') {
          callbacks.onProgress({
            currentPage: data.currentPage || 0,
            totalPages: data.totalPages || 0,
            status: data.status || 'processing',
          });
        } else if (data.type === 'done') {
          callbacks.onDone({
            status: data.status,
            conversationId: data.conversationId,
            error: data.error,
          });
          eventSource.close();
        }
      } catch (err) {
        console.error('[DocumentAPI] SSE parse error:', err);
      }
    };
    
    eventSource.onerror = () => {
      callbacks.onError('连接中断');
      eventSource.close();
    };
    
    // Return cleanup function
    return () => eventSource.close();
  },
};

// ============================================================
// Admin API
// ============================================================

// Create a separate axios instance for admin API
const adminApiInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Admin request interceptor - add admin token
adminApiInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('admin_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Admin response interceptor
adminApiInstance.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse<unknown>>) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('admin_token');
      if (window.location.pathname.startsWith('/admin') && window.location.pathname !== '/admin') {
        window.location.href = '/admin';
      }
    }
    const message = error.response?.data?.error || error.message || '请求失败';
    return Promise.reject(new Error(message));
  }
);

export interface AdminStats {
  users: {
    total: number;
    today: number;
    thisWeek: number;
    thisMonth: number;
    active: number;
  };
  content: {
    conversations: number;
    messages: number;
    cards: number;
    documentTasks: number;
    categories: number;
    posts: number;
    generatedNotes: number;
  };
  recent: {
    conversations: number;
    cards: number;
    posts: number;
  };
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
  createdAt: string;
  lastSyncAt: string | null;
  isBetaUser: boolean;
  allowedModels: string[];
  inviteCode?: string;
  inviteCodeAllowedModels?: string[];
  activeApiKey?: {
    keyPrefix: string;
    provider: string;
    supportedModels?: string[];
  } | null;
  stats: {
    conversations: number;
    cards: number;
    categories: number;
    posts: number;
  };
}

export interface ServerStatus {
  server: {
    nodeVersion: string;
    platform: string;
    arch: string;
    uptime: number;
    uptimeFormatted: string;
  };
  memory: {
    total: string;
    used: string;
    free: string;
    usagePercent: string;
    process: {
      heapTotal: string;
      heapUsed: string;
      rss: string;
      external: string;
    };
  };
  disk: Array<{
    path: string;
    total: string;
    used: string;
    free: string;
    usagePercent: string;
  }>;
  cpu: {
    cores: number;
    model: string;
    loadAverage: {
      '1min': string;
      '5min': string;
      '15min': string;
    };
    usage: {
      user: number;
      system: number;
    };
  };
  database: {
    status: string;
  };
  timestamp: string;
}

// Invite Code types
export interface InviteCode {
  id: string;
  code: string;
  description: string | null;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  usersCount?: number;
  allowedModels: string[];
}

// API Key Pool types
export interface ApiKeyPoolItem {
  id: string;
  provider: string;
  providerName?: string;
  apiKey: string; // masked
  keyPrefix?: string;
  description: string | null;
  dailyLimit: number;
  totalLimit: number | null;
  rpmLimit?: number;
  tpmLimit?: number;
  totalUsage: number;
  totalTokens?: number;
  isActive: boolean;
  isExhausted: boolean;
  isValid?: boolean;
  validationError?: string;
  lastValidatedAt?: string;
  supportedModels?: string[];
  defaultModel?: string;
  createdAt: string;
  updatedAt: string;
  assignmentsCount: number;
  currentDailyUsage: number;
  activeAssignments: Array<{
    userId: string;
    userName: string;
    userEmail: string;
    usageCount: number;
    dailyUsage: number;
  }>;
}

// Batch import result
export interface BatchImportResult {
  summary: {
    total: number;
    success: number;
    duplicate: number;
    invalid: number;
    error: number;
  };
  results: Array<{
    key: string;
    keyPrefix: string;
    provider: string;
    providerName: string;
    status: 'success' | 'duplicate' | 'invalid' | 'error';
    error?: string;
    id?: string;
  }>;
}

// API Key validation result
export interface ApiKeyValidationResult {
  isValid: boolean;
  provider: string;
  providerName: string;
  keyPrefix: string;
  error?: string;
  quotaInfo?: {
    dailyLimit?: number;
    remainingQuota?: number;
    usedQuota?: number;
  };
  supportedModels?: string[];
  defaultModel?: string;
}

// API Usage Stats
export interface ApiUsageStats {
  keys: {
    total: number;
    active: number;
    exhausted: number;
    invalid?: number;
    byProvider?: Array<{ provider: string; count: number }>;
  };
  assignments: {
    total: number;
    active: number;
  };
  users: {
    betaTotal: number;
    withActiveApi?: number;
  };
  usage: {
    totalCalls: number;
    todayCalls: number;
  };
  topUsers: Array<{
    userId: string;
    userName: string;
    userEmail: string;
    provider?: string;
    usageCount: number;
    dailyUsage: number;
  }>;
}

// ============================================================
// Data Management Types
// ============================================================

// Pagination response
export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// User summary (used in data items)
export interface UserSummary {
  id: string;
  name: string;
  email: string;
}

// Category summary
export interface CategorySummary {
  id: string;
  name: string;
}

// Conversation
export interface AdminConversation {
  id: string;
  externalId?: string;
  platform: string;
  title: string;
  note?: string;
  annotation?: string;
  isMeaningful: boolean;
  userId: string;
  user: UserSummary;
  categoryId?: string;
  category?: CategorySummary;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string;
}

// Message
export interface AdminMessage {
  id: string;
  role: string;
  content: string;
  conversationId: string;
  conversation?: {
    id: string;
    title: string;
    user: UserSummary;
  };
  timestamp: string;
  parts?: unknown;
  isExcluded: boolean;
}

// Knowledge Card
export interface AdminCard {
  id: string;
  front: string;
  back: string;
  userId: string;
  user: UserSummary;
  categoryId?: string;
  category?: CategorySummary;
  folder?: { id: string; name: string };
  folderId?: string;
  createdAt: string;
  updatedAt: string;
}

// Generated Note
export interface AdminGeneratedNote {
  id: string;
  title?: string;
  content: string;
  format: string;
  userId: string;
  user: UserSummary;
  categoryId?: string;
  category?: CategorySummary;
  createdAt: string;
  updatedAt: string;
}

// Post
export interface AdminPost {
  id: string;
  title: string;
  content?: string;
  isPublic: boolean;
  allowFork: boolean;
  viewCount: number;
  likeCount: number;
  forkCount: number;
  userId: string;
  user: UserSummary;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

// Document Task
export interface AdminDocumentTask {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  filePath?: string;
  status: string;
  progress: number;
  error?: string;
  result?: unknown;
  userId: string;
  user: UserSummary;
  createdAt: string;
  updatedAt: string;
}

// Data counts
export interface DataCounts {
  conversations: number;
  messages: number;
  cards: number;
  generatedNotes: number;
  posts: number;
  documentTasks: number;
  categories: number;
  shares: number;
}

export const adminApi = {
  login: (username: string, password: string) =>
    adminApiInstance.post('/admin/login', { username, password }),
  
  getStats: () =>
    adminApiInstance.get<ApiResponse<AdminStats>>('/admin/stats'),
  
  getUsers: (params?: { page?: number; limit?: number; search?: string }) =>
    adminApiInstance.get<ApiResponse<{ users: AdminUser[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>>('/admin/users', { params }),
  
  deleteUser: (id: string) =>
    adminApiInstance.delete<ApiResponse<{ deletedUser: { id: string; email: string; name: string; isBetaUser: boolean }; releasedApiKeys: number }>>(`/admin/users/${id}`),
  
  updateUser: (id: string, data: { allowedModels?: string[]; isBetaUser?: boolean }) =>
    adminApiInstance.put<ApiResponse<{ id: string; email: string; name: string; isBetaUser: boolean; allowedModels: string[] }>>(`/admin/users/${id}`, data),
  
  getServerStatus: () =>
    adminApiInstance.get<ApiResponse<ServerStatus>>('/admin/server'),
  
  // Invite Codes
  createInviteCode: (data: { code?: string; description?: string; maxUses?: number; expiresAt?: string; allowedModels?: string[] }) =>
    adminApiInstance.post<ApiResponse<InviteCode>>('/admin/invite-codes', data),
  
  getInviteCodes: (params?: { page?: number; limit?: number }) =>
    adminApiInstance.get<ApiResponse<{ codes: InviteCode[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>>('/admin/invite-codes', { params }),
  
  updateInviteCode: (id: string, data: { description?: string; maxUses?: number; isActive?: boolean; expiresAt?: string | null; allowedModels?: string[] }) =>
    adminApiInstance.put<ApiResponse<InviteCode>>(`/admin/invite-codes/${id}`, data),
  
  deleteInviteCode: (id: string) =>
    adminApiInstance.delete(`/admin/invite-codes/${id}`),
  
  // API Keys
  createApiKey: (data: { apiKey: string; provider?: string; description?: string; dailyLimit?: number; totalLimit?: number }) =>
    adminApiInstance.post<ApiResponse<ApiKeyPoolItem>>('/admin/api-keys', data),
  
  getApiKeys: (params?: { page?: number; limit?: number }) =>
    adminApiInstance.get<ApiResponse<{ keys: ApiKeyPoolItem[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>>('/admin/api-keys', { params }),
  
  getApiKeyProviders: () =>
    adminApiInstance.get<ApiResponse<{ providers: Array<{ provider: string; providerName: string; models: string[] }> }>>('/admin/api-keys/providers'),
  
  updateApiKey: (id: string, data: { description?: string; dailyLimit?: number; totalLimit?: number; isActive?: boolean; isExhausted?: boolean; defaultModel?: string }) =>
    adminApiInstance.put<ApiResponse<ApiKeyPoolItem>>(`/admin/api-keys/${id}`, data),
  
  deleteApiKey: (id: string) =>
    adminApiInstance.delete(`/admin/api-keys/${id}`),
  
  getApiUsageStats: () =>
    adminApiInstance.get<ApiResponse<ApiUsageStats>>('/admin/api-usage'),
  
  // Batch import & validation
  batchImportApiKeys: (data: { keys: string | string[]; validateFirst?: boolean; dailyLimit?: number; provider?: string }) =>
    adminApiInstance.post<ApiResponse<BatchImportResult>>('/admin/api-keys/batch', data),
  
  validateApiKey: (apiKey: string) =>
    adminApiInstance.post<ApiResponse<ApiKeyValidationResult>>('/admin/api-keys/validate', { apiKey }),
  
  revalidateApiKey: (id: string) =>
    adminApiInstance.post<ApiResponse<ApiKeyPoolItem>>(`/admin/api-keys/${id}/revalidate`),
  
  getApiKeyDetails: (id: string) =>
    adminApiInstance.get<ApiResponse<ApiKeyPoolItem & { assignments: { total: number; active: number; list: Array<unknown> } }>>(`/admin/api-keys/${id}/details`),
  
  // ============================================================
  // Data Management APIs
  // ============================================================
  
  // Data counts
  getDataCounts: () =>
    adminApiInstance.get<ApiResponse<DataCounts>>('/admin/data/counts'),
  
  // Batch delete
  batchDeleteData: (type: string, ids: string[]) =>
    adminApiInstance.delete<ApiResponse<{ deletedCount: number }>>('/admin/data/batch', { data: { type, ids } }),
  
  // Conversations
  getConversations: (params?: { page?: number; limit?: number; search?: string; platform?: string; userId?: string }) =>
    adminApiInstance.get<ApiResponse<{ conversations: AdminConversation[]; pagination: PaginationInfo }>>('/admin/data/conversations', { params }),
  
  getConversationDetails: (id: string) =>
    adminApiInstance.get<ApiResponse<AdminConversation & { messages: AdminMessage[]; tags: Array<{ tag: { id: string; name: string } }> }>>(`/admin/data/conversations/${id}`),
  
  updateConversation: (id: string, data: { title?: string; note?: string; annotation?: string; isMeaningful?: boolean; platform?: string; categoryId?: string }) =>
    adminApiInstance.put<ApiResponse<AdminConversation>>(`/admin/data/conversations/${id}`, data),
  
  deleteConversation: (id: string) =>
    adminApiInstance.delete(`/admin/data/conversations/${id}`),
  
  // Messages
  getMessages: (params?: { page?: number; limit?: number; search?: string; conversationId?: string; role?: string }) =>
    adminApiInstance.get<ApiResponse<{ messages: AdminMessage[]; pagination: PaginationInfo }>>('/admin/data/messages', { params }),
  
  updateMessage: (id: string, data: { content?: string; isExcluded?: boolean }) =>
    adminApiInstance.put<ApiResponse<AdminMessage>>(`/admin/data/messages/${id}`, data),
  
  deleteMessage: (id: string) =>
    adminApiInstance.delete(`/admin/data/messages/${id}`),
  
  // Knowledge Cards
  getCards: (params?: { page?: number; limit?: number; search?: string; userId?: string }) =>
    adminApiInstance.get<ApiResponse<{ cards: AdminCard[]; pagination: PaginationInfo }>>('/admin/data/cards', { params }),
  
  getCardDetails: (id: string) =>
    adminApiInstance.get<ApiResponse<AdminCard & { tags: Array<{ tag: { id: string; name: string } }>; reviews: Array<unknown> }>>(`/admin/data/cards/${id}`),
  
  updateCard: (id: string, data: { front?: string; back?: string; categoryId?: string; folderId?: string }) =>
    adminApiInstance.put<ApiResponse<AdminCard>>(`/admin/data/cards/${id}`, data),
  
  deleteCard: (id: string) =>
    adminApiInstance.delete(`/admin/data/cards/${id}`),
  
  // Generated Notes
  getGeneratedNotes: (params?: { page?: number; limit?: number; search?: string; userId?: string }) =>
    adminApiInstance.get<ApiResponse<{ notes: AdminGeneratedNote[]; pagination: PaginationInfo }>>('/admin/data/generated-notes', { params }),
  
  updateGeneratedNote: (id: string, data: { title?: string; content?: string; categoryId?: string }) =>
    adminApiInstance.put<ApiResponse<AdminGeneratedNote>>(`/admin/data/generated-notes/${id}`, data),
  
  deleteGeneratedNote: (id: string) =>
    adminApiInstance.delete(`/admin/data/generated-notes/${id}`),
  
  // Posts
  getPosts: (params?: { page?: number; limit?: number; search?: string; userId?: string; status?: string }) =>
    adminApiInstance.get<ApiResponse<{ posts: AdminPost[]; pagination: PaginationInfo }>>('/admin/data/posts', { params }),
  
  updatePost: (id: string, data: { title?: string; content?: string; status?: string; isPublic?: boolean }) =>
    adminApiInstance.put<ApiResponse<AdminPost>>(`/admin/data/posts/${id}`, data),
  
  deletePost: (id: string) =>
    adminApiInstance.delete(`/admin/data/posts/${id}`),
  
  // Document Tasks
  getDocumentTasks: (params?: { page?: number; limit?: number; status?: string; userId?: string }) =>
    adminApiInstance.get<ApiResponse<{ tasks: AdminDocumentTask[]; pagination: PaginationInfo }>>('/admin/data/document-tasks', { params }),
  
  deleteDocumentTask: (id: string) =>
    adminApiInstance.delete(`/admin/data/document-tasks/${id}`),
};
