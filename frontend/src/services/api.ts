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
  register: (data: { email: string; password: string; name: string }) =>
    api.post('/auth/register', data),
  
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  
  getMe: () => api.get('/auth/me'),
  
  updateProfile: (data: { name?: string; avatar?: string; bio?: string }) =>
    api.put('/auth/me', data),
  
  refresh: () => api.post('/auth/refresh'),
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
    apiKey: string;
    baseUrl?: string;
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
