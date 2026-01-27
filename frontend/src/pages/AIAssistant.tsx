import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PaperAirplaneIcon,
  SparklesIcon,
  FolderIcon,
  DocumentTextIcon,
  ChatBubbleLeftRightIcon,
  LightBulbIcon,
  BookOpenIcon,
  AcademicCapIcon,
  CpuChipIcon,
  ChevronDownIcon,
  TrashIcon,
  ArrowTopRightOnSquareIcon,
  PlusIcon,
  PencilIcon,
  CheckIcon,
  XMarkIcon,
  ChatBubbleOvalLeftEllipsisIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Bars3Icon,
  StopIcon,
} from '@heroicons/react/24/outline';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';
import { aiApi, categoryApi, settingsApi, ChatStreamEvent } from '../services/api';
import type { Category, AIChatMessage } from '../types';
import clsx from 'clsx';
import { useNavigate } from 'react-router-dom';

interface AIModel {
  id: string;
  name: string;
}

interface AISession {
  id: string;
  title: string | null;
  categoryIds: string[];
  createdAt: string;
  updatedAt: string;
  preview: string;
}

const AI_PROVIDERS = [
  { id: 'openai', name: 'OpenAI' },
  { id: 'anthropic', name: 'Claude' },
  { id: 'google', name: 'Gemini' },
  { id: 'deepseek', name: 'DeepSeek' },
];

interface ChatMessage extends AIChatMessage {
  isLoading?: boolean;
  isStreaming?: boolean;
}

const suggestions = [
  { icon: LightBulbIcon, text: '总结这个分区的核心知识点' },
  { icon: BookOpenIcon, text: '帮我解释一下某个概念' },
  { icon: AcademicCapIcon, text: '给我一些学习建议' },
  { icon: ChatBubbleLeftRightIcon, text: '这个主题还有什么遗漏？' },
];

export default function AIAssistant() {
  const navigate = useNavigate();
  
  // Categories state
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  
  // Sessions state
  const [sessions, setSessions] = useState<AISession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  
  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  
  // Session editing state
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  
  // AI configuration state
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [models, setModels] = useState<AIModel[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  
  // Sidebar collapse state
  const [isCategorySidebarCollapsed, setIsCategorySidebarCollapsed] = useState(false);
  const [isSessionSidebarCollapsed, setIsSessionSidebarCollapsed] = useState(false);
  
  // Load categories and AI settings on mount
  useEffect(() => {
    async function fetchCategories() {
      try {
        const res = await categoryApi.getAll();
        setCategories(res.data.data);
      } catch (error) {
        toast.error('加载分区失败');
      }
    }
    
    async function loadAISettings() {
      try {
        const res = await settingsApi.getAISettings();
        if (res.data.data?.provider && res.data.data?.selectedModel) {
          setSelectedProvider(res.data.data.provider);
          setSelectedModel(res.data.data.selectedModel);
          fetchModels(res.data.data.provider);
        }
      } catch (err) {
        console.error('Failed to load AI settings:', err);
      }
    }
    
    fetchCategories();
    loadAISettings();
  }, []);

  // Load sessions when category changes
  useEffect(() => {
    if (selectedCategoryId) {
      loadSessionsForCategory(selectedCategoryId);
    } else {
      setSessions([]);
      setSelectedSessionId(null);
      setMessages([]);
    }
  }, [selectedCategoryId]);

  // Load messages when session changes
  useEffect(() => {
    if (selectedSessionId) {
      loadMessagesForSession(selectedSessionId);
    } else {
      setMessages([]);
    }
  }, [selectedSessionId]);

  const loadSessionsForCategory = async (categoryId: string) => {
    setIsLoadingSessions(true);
    try {
      const res = await aiApi.getSessionsByCategory(categoryId);
      setSessions(res.data.data.sessions || []);
      // Auto-select first session if exists
      if (res.data.data.sessions?.length > 0) {
        setSelectedSessionId(res.data.data.sessions[0].id);
      } else {
        setSelectedSessionId(null);
      }
    } catch (err) {
      console.error('Failed to load sessions:', err);
      toast.error('加载对话列表失败');
    } finally {
      setIsLoadingSessions(false);
    }
  };

  const loadMessagesForSession = async (sessionId: string) => {
    setIsLoadingMessages(true);
    try {
      const res = await aiApi.getSession(sessionId);
      setMessages(res.data.data.messages || []);
    } catch (err) {
      console.error('Failed to load messages:', err);
      toast.error('加载对话消息失败');
    } finally {
      setIsLoadingMessages(false);
    }
  };

  const fetchModels = async (provider: string) => {
    if (!provider) return;
    
    setIsLoadingModels(true);
    try {
      const settingsRes = await settingsApi.getFullAISettings();
      const settings = settingsRes.data.data;
      
      if (!settings?.apiKey) {
        setModels([]);
        return;
      }
      
      const res = await settingsApi.fetchModels({
        provider,
        apiKey: settings.apiKey,
        baseUrl: settings.baseUrl,
      });
      
      if (res.data.data?.models) {
        setModels(res.data.data.models);
      }
    } catch (err) {
      console.error('Failed to fetch models:', err);
      setModels([]);
    } finally {
      setIsLoadingModels(false);
    }
  };

  const handleProviderChange = (provider: string) => {
    setSelectedProvider(provider);
    setSelectedModel('');
    setModels([]);
    if (provider) {
      fetchModels(provider);
    }
  };
  
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);
  
  const handleCategorySelect = (categoryId: string) => {
    if (categoryId === selectedCategoryId) return;
    setSelectedCategoryId(categoryId);
    setSelectedSessionId(null);
    setMessages([]);
  };

  const handleSessionSelect = (sessionId: string) => {
    if (sessionId === selectedSessionId) return;
    setSelectedSessionId(sessionId);
  };

  const handleCreateSession = async () => {
    if (!selectedCategoryId) return;
    
    try {
      const res = await aiApi.createSession([selectedCategoryId]);
      const newSession = res.data.data;
      
      // Add to sessions list
      setSessions(prev => [{
        id: newSession.id,
        title: newSession.title,
        categoryIds: newSession.categoryIds,
        createdAt: newSession.createdAt,
        updatedAt: newSession.updatedAt,
        preview: '新对话',
      }, ...prev]);
      
      // Select the new session
      setSelectedSessionId(newSession.id);
      setMessages([]);
      
      toast.success('已创建新对话');
    } catch (err) {
      console.error('Failed to create session:', err);
      toast.error('创建对话失败');
    }
  };

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('确定要删除这个对话吗？')) return;
    
    try {
      await aiApi.deleteSession(sessionId);
      setSessions(prev => prev.filter(s => s.id !== sessionId));
      
      if (selectedSessionId === sessionId) {
        setSelectedSessionId(sessions.length > 1 ? sessions.find(s => s.id !== sessionId)?.id || null : null);
        setMessages([]);
      }
      
      toast.success('对话已删除');
    } catch (err) {
      console.error('Failed to delete session:', err);
      toast.error('删除失败');
    }
  };

  const handleStartEditTitle = (session: AISession, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSessionId(session.id);
    setEditingTitle(session.title || session.preview || '');
  };

  const handleSaveTitle = async (sessionId: string) => {
    try {
      await aiApi.updateSession(sessionId, { title: editingTitle });
      setSessions(prev => prev.map(s => 
        s.id === sessionId ? { ...s, title: editingTitle, preview: editingTitle || s.preview } : s
      ));
      setEditingSessionId(null);
    } catch (err) {
      console.error('Failed to update title:', err);
      toast.error('更新失败');
    }
  };

  const handleCancelEditTitle = () => {
    setEditingSessionId(null);
    setEditingTitle('');
  };
  
  // Stop streaming
  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setIsLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading || !selectedSessionId) return;
    
    const userMessageContent = input;
    const userMessage: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: userMessageContent,
      createdAt: new Date().toISOString(),
    };
    
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setIsStreaming(true);
    
    // Add streaming message placeholder
    const streamingMessageId = `streaming-${Date.now()}`;
    const streamingMessage: ChatMessage = {
      id: streamingMessageId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
      isStreaming: true,
    };
    setMessages(prev => [...prev, streamingMessage]);
    
    // AI config
    const aiConfig = selectedProvider && selectedModel 
      ? { provider: selectedProvider, model: selectedModel }
      : undefined;
    
    // Start streaming
    abortControllerRef.current = aiApi.chatStream(
      selectedSessionId,
      userMessageContent,
      {
        onContent: (content) => {
          // Append content to the streaming message
          setMessages(prev => prev.map(m => 
            m.id === streamingMessageId
              ? { ...m, content: m.content + content }
              : m
          ));
        },
        onReferences: (references) => {
          // Add references to the streaming message
          setMessages(prev => prev.map(m => 
            m.id === streamingMessageId
              ? { ...m, references }
              : m
          ));
        },
        onDone: (messageId) => {
          // Finalize the message
          setMessages(prev => prev.map(m => 
            m.id === streamingMessageId
              ? { ...m, id: messageId || m.id, isStreaming: false }
              : m
          ));
          setIsLoading(false);
          setIsStreaming(false);
          abortControllerRef.current = null;
          
          // Update session preview in the list
          setSessions(prev => prev.map(s => 
            s.id === selectedSessionId 
              ? { ...s, preview: s.title || userMessageContent.slice(0, 50), updatedAt: new Date().toISOString() }
              : s
          ));
        },
        onError: (error) => {
          // Handle error
          setMessages(prev => prev.map(m => 
            m.id === streamingMessageId
              ? { ...m, content: m.content || error, isStreaming: false }
              : m
          ));
          setIsLoading(false);
          setIsStreaming(false);
          abortControllerRef.current = null;
          
          if (error !== '请求失败') {
            toast.error(error);
          }
        },
      },
      aiConfig
    );
  };

  const handleNavigateToNote = (conversationId: string) => {
    navigate(`/notes/${conversationId}`);
  };

  const selectedCategory = categories.find(c => c.id === selectedCategoryId);
  const selectedSession = sessions.find(s => s.id === selectedSessionId);
  
  return (
    <div className="h-[calc(100vh-8rem)] flex gap-4">
      {/* Left Sidebar - Category Selection */}
      <AnimatePresence mode="wait">
        {isCategorySidebarCollapsed ? (
          <motion.div
            key="collapsed-category"
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            className="flex-shrink-0"
          >
            <div className="card p-2 h-full flex flex-col items-center">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setIsCategorySidebarCollapsed(false)}
                className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                title="展开分区栏"
              >
                <ChevronRightIcon className="w-4 h-4 text-surface-500" />
              </motion.button>
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center mt-2">
                <FolderIcon className="w-4 h-4 text-white" />
              </div>
              {selectedCategory && (
                <div 
                  className="w-3 h-3 rounded-full mt-2"
                  style={{ backgroundColor: selectedCategory.color }}
                  title={selectedCategory.name}
                />
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="expanded-category"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="w-56 flex-shrink-0 flex flex-col"
          >
            <div className="card p-4 flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center shadow-lg shadow-primary-500/20">
                    <FolderIcon className="w-4 h-4 text-white" />
                  </div>
                  <h3 className="font-semibold text-sm text-surface-900 dark:text-white">知识分区</h3>
                </div>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setIsCategorySidebarCollapsed(true)}
                  className="p-1 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                  title="收起分区栏"
                >
                  <ChevronLeftIcon className="w-4 h-4 text-surface-400" />
                </motion.button>
              </div>
          
          <div className="flex-1 overflow-y-auto space-y-1">
            {categories.length > 0 ? (
              categories.map((cat) => (
                <motion.button
                  key={cat.id}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => handleCategorySelect(cat.id)}
                  disabled={isLoading}
                  className={clsx(
                    'w-full flex items-center gap-2 p-2 rounded-lg transition-all text-left',
                    selectedCategoryId === cat.id
                      ? 'bg-primary-50 dark:bg-primary-900/30 ring-1 ring-primary-500/50'
                      : 'hover:bg-surface-100 dark:hover:bg-surface-700/50'
                  )}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className={clsx(
                    'font-medium text-xs transition-colors truncate',
                    selectedCategoryId === cat.id
                      ? 'text-primary-700 dark:text-primary-300'
                      : 'text-surface-700 dark:text-surface-300'
                  )}>
                    {cat.name}
                  </span>
                </motion.button>
              ))
            ) : (
              <div className="text-center py-6">
                <FolderIcon className="w-8 h-8 mx-auto text-surface-300 dark:text-surface-600 mb-2" />
                <p className="text-xs text-surface-500">暂无分区</p>
              </div>
            )}
          </div>
          
          {/* AI Model Selection */}
          <div className="pt-3 mt-3 border-t border-surface-200 dark:border-surface-700">
            <div className="flex items-center gap-1.5 mb-2">
              <CpuChipIcon className="w-3.5 h-3.5 text-surface-500" />
              <span className="text-xs font-medium text-surface-600 dark:text-surface-400">AI 模型</span>
            </div>
            
            <div className="space-y-1.5">
              <div className="relative">
                <select
                  value={selectedProvider}
                  onChange={(e) => handleProviderChange(e.target.value)}
                  className="input text-xs py-1.5 appearance-none pr-6"
                >
                  <option value="">默认</option>
                  {AI_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-surface-400 pointer-events-none" />
              </div>
              
              <div className="relative">
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="input text-xs py-1.5 appearance-none pr-6"
                  disabled={isLoadingModels || !selectedProvider}
                >
                  <option value="">
                    {isLoadingModels ? '加载...' : '默认'}
                  </option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-surface-400 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>
      </motion.div>
        )}
      </AnimatePresence>

      {/* Middle Sidebar - Sessions List */}
      <AnimatePresence mode="wait">
        {isSessionSidebarCollapsed ? (
          <motion.div
            key="collapsed-session"
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            className="flex-shrink-0"
          >
            <div className="card p-2 h-full flex flex-col items-center">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setIsSessionSidebarCollapsed(false)}
                className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                title="展开对话栏"
              >
                <ChevronRightIcon className="w-4 h-4 text-surface-500" />
              </motion.button>
              <ChatBubbleOvalLeftEllipsisIcon className="w-5 h-5 text-surface-400 mt-2" />
              {sessions.length > 0 && (
                <span className="text-[10px] text-surface-500 mt-1">{sessions.length}</span>
              )}
              {selectedCategoryId && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={handleCreateSession}
                  className="p-1.5 rounded-lg bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:hover:bg-primary-900/50 transition-colors mt-2"
                  title="新建对话"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                </motion.button>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="expanded-session"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ delay: 0.05 }}
            className="w-56 flex-shrink-0 flex flex-col"
          >
            <div className="card p-4 flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ChatBubbleOvalLeftEllipsisIcon className="w-4 h-4 text-surface-500" />
                  <h3 className="font-semibold text-sm text-surface-900 dark:text-white">对话列表</h3>
                </div>
                <div className="flex items-center gap-1">
                  {selectedCategoryId && (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={handleCreateSession}
                      className="p-1.5 rounded-lg bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:hover:bg-primary-900/50 transition-colors"
                      title="新建对话"
                    >
                      <PlusIcon className="w-4 h-4" />
                    </motion.button>
                  )}
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setIsSessionSidebarCollapsed(true)}
                    className="p-1 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                    title="收起对话栏"
                  >
                    <ChevronLeftIcon className="w-4 h-4 text-surface-400" />
                  </motion.button>
                </div>
              </div>
          
              <div className="flex-1 overflow-y-auto space-y-1">
                {!selectedCategoryId ? (
                  <div className="text-center py-8">
                    <p className="text-xs text-surface-500">请先选择分区</p>
                  </div>
                ) : isLoadingSessions ? (
                  <div className="text-center py-8">
                    <p className="text-xs text-surface-500">加载中...</p>
                  </div>
                ) : sessions.length === 0 ? (
                  <div className="text-center py-8">
                    <ChatBubbleOvalLeftEllipsisIcon className="w-8 h-8 mx-auto text-surface-300 dark:text-surface-600 mb-2" />
                    <p className="text-xs text-surface-500 mb-2">暂无对话</p>
                    <button
                      onClick={handleCreateSession}
                      className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                    >
                      创建第一个对话
                    </button>
                  </div>
            ) : (
              sessions.map((session) => (
                <motion.div
                  key={session.id}
                  whileHover={{ scale: 1.01 }}
                  onClick={() => handleSessionSelect(session.id)}
                  className={clsx(
                    'w-full p-2.5 rounded-lg transition-all cursor-pointer group',
                    selectedSessionId === session.id
                      ? 'bg-primary-50 dark:bg-primary-900/30 ring-1 ring-primary-500/50'
                      : 'hover:bg-surface-100 dark:hover:bg-surface-700/50'
                  )}
                >
                  {editingSessionId === session.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveTitle(session.id);
                          if (e.key === 'Escape') handleCancelEditTitle();
                        }}
                        className="flex-1 text-xs px-1.5 py-0.5 rounded border border-primary-300 focus:outline-none focus:ring-1 focus:ring-primary-500"
                        autoFocus
                      />
                      <button
                        onClick={(e) => { e.stopPropagation(); handleSaveTitle(session.id); }}
                        className="p-0.5 text-green-600 hover:text-green-700"
                      >
                        <CheckIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleCancelEditTitle(); }}
                        className="p-0.5 text-surface-400 hover:text-surface-600"
                      >
                        <XMarkIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <p className={clsx(
                          'text-xs font-medium truncate',
                          selectedSessionId === session.id
                            ? 'text-primary-700 dark:text-primary-300'
                            : 'text-surface-700 dark:text-surface-300'
                        )}>
                          {session.title || session.preview}
                        </p>
                        <p className="text-[10px] text-surface-400 mt-0.5">
                          {new Date(session.updatedAt).toLocaleDateString('zh-CN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => handleStartEditTitle(session, e)}
                          className="p-1 text-surface-400 hover:text-surface-600 dark:hover:text-surface-300"
                          title="编辑标题"
                        >
                          <PencilIcon className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => handleDeleteSession(session.id, e)}
                          className="p-1 text-surface-400 hover:text-red-500"
                          title="删除对话"
                        >
                          <TrashIcon className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              ))
            )}
          </div>
        </div>
      </motion.div>
        )}
      </AnimatePresence>
      
      {/* Main Chat Area */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex-1 card overflow-hidden flex flex-col"
      >
        {/* Chat Header */}
        <div className="px-5 py-3 border-b border-surface-200 dark:border-surface-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Toggle sidebars button */}
            {(isCategorySidebarCollapsed || isSessionSidebarCollapsed) && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  setIsCategorySidebarCollapsed(false);
                  setIsSessionSidebarCollapsed(false);
                }}
                className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                title="展开侧边栏"
              >
                <Bars3Icon className="w-5 h-5 text-surface-500" />
              </motion.button>
            )}
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-red-500 flex items-center justify-center shadow-lg shadow-orange-500/20">
              <SparklesIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-display font-bold text-base text-surface-900 dark:text-white">
                {selectedCategory && selectedSession ? (
                  <span className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: selectedCategory.color }}
                    />
                    {selectedSession.title || selectedSession.preview || '新对话'}
                  </span>
                ) : selectedCategory ? (
                  `${selectedCategory.name} 助手`
                ) : (
                  'AI 智能助手'
                )}
              </h1>
              <p className="text-xs text-surface-500">
                {selectedCategory 
                  ? `基于「${selectedCategory.name}」分区的笔记回答`
                  : '选择分区开始对话'}
              </p>
            </div>
          </div>
        </div>
        
        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto">
          {!selectedCategoryId ? (
            <div className="h-full flex flex-col items-center justify-center p-8">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center max-w-md"
              >
                <div className="relative mb-6">
                  <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-red-500 flex items-center justify-center shadow-2xl shadow-orange-500/30">
                    <SparklesIcon className="w-10 h-10 text-white" />
                  </div>
                </div>
                
                <h2 className="text-xl font-display font-bold text-surface-900 dark:text-white mb-2">
                  选择一个知识分区
                </h2>
                <p className="text-sm text-surface-500 leading-relaxed">
                  从左侧选择分区，AI 将基于该分区内的所有笔记回答问题。
                </p>
              </motion.div>
            </div>
          ) : !selectedSessionId ? (
            <div className="h-full flex flex-col items-center justify-center p-8">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center max-w-md"
              >
                <ChatBubbleOvalLeftEllipsisIcon className="w-16 h-16 mx-auto text-surface-300 dark:text-surface-600 mb-4" />
                <h2 className="text-xl font-display font-bold text-surface-900 dark:text-white mb-2">
                  选择或创建对话
                </h2>
                <p className="text-sm text-surface-500 mb-4">
                  从中间栏选择一个对话，或点击 + 创建新对话
                </p>
                <button
                  onClick={handleCreateSession}
                  className="btn-primary text-sm"
                >
                  <PlusIcon className="w-4 h-4 mr-1.5" />
                  创建新对话
                </button>
              </motion.div>
            </div>
          ) : isLoadingMessages ? (
            <div className="h-full flex items-center justify-center">
              <p className="text-sm text-surface-500">加载消息中...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 }}
                className="text-center max-w-md"
              >
                <div className="relative mb-6">
                  <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-red-500 flex items-center justify-center shadow-2xl shadow-orange-500/30">
                    <SparklesIcon className="w-10 h-10 text-white" />
                  </div>
                  <div className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-green-500 flex items-center justify-center shadow-lg">
                    <span className="text-white text-[10px] font-bold">AI</span>
                  </div>
                </div>
                
                <h2 className="text-xl font-display font-bold text-surface-900 dark:text-white mb-2">
                  有什么想问的？
                </h2>
                <p className="text-sm text-surface-500 mb-6">
                  我会根据「{selectedCategory?.name}」分区的笔记回答问题
                </p>
                
                {/* Suggestion Cards */}
                <div className="grid grid-cols-2 gap-2">
                  {suggestions.map((suggestion, i) => (
                    <motion.button
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3 + i * 0.05 }}
                      whileHover={{ scale: 1.02, y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setInput(suggestion.text)}
                      className="flex items-center gap-2 p-3 rounded-lg border border-surface-200 dark:border-surface-700 hover:border-primary-300 dark:hover:border-primary-700 hover:bg-primary-50/50 dark:hover:bg-primary-900/20 hover:shadow-md text-left transition-all group"
                    >
                      <suggestion.icon className="w-4 h-4 flex-shrink-0 text-surface-400 group-hover:text-primary-500 transition-colors" />
                      <span className="text-xs text-surface-700 dark:text-surface-300">{suggestion.text}</span>
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            </div>
          ) : (
            <div className="p-5 space-y-5">
              <AnimatePresence>
                {messages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={clsx(
                      'flex gap-3',
                      message.role === 'user' ? 'justify-end' : 'justify-start'
                    )}
                  >
                    {message.role === 'assistant' && (
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 via-orange-500 to-red-500 flex items-center justify-center flex-shrink-0 shadow-lg shadow-orange-500/20">
                        <SparklesIcon className="w-4 h-4 text-white" />
                      </div>
                    )}
                    
                    <div
                      className={clsx(
                        'max-w-[75%] rounded-xl p-3',
                        message.role === 'user'
                          ? 'bg-gradient-to-br from-primary-500 to-primary-600 text-white shadow-lg shadow-primary-500/20'
                          : 'bg-surface-100 dark:bg-surface-700/50'
                      )}
                    >
                      {message.isLoading ? (
                        <div className="flex items-center gap-2">
                          <div className="flex gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                            <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                            <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                          </div>
                          <span className="text-surface-500 text-xs">思考中...</span>
                        </div>
                      ) : message.isStreaming && !message.content ? (
                        <div className="flex items-center gap-2">
                          <div className="flex gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                            <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                            <span className="w-1.5 h-1.5 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                          </div>
                          <span className="text-surface-500 text-xs">正在生成...</span>
                        </div>
                      ) : (
                        <>
                          <div className={clsx(
                            'text-sm',
                            message.role === 'assistant' ? 'prose-chatnote' : ''
                          )}>
                            <ReactMarkdown>{message.content}</ReactMarkdown>
                            {/* Typing cursor for streaming */}
                            {message.isStreaming && message.content && (
                              <span className="inline-block w-2 h-4 ml-0.5 bg-primary-500 animate-pulse" />
                            )}
                          </div>
                          
                          {/* References with Jump Links */}
                          {message.references && message.references.length > 0 && !message.isStreaming && (
                            <div className="mt-3 pt-3 border-t border-surface-200 dark:border-surface-600">
                              <p className="text-[10px] text-surface-500 mb-2 flex items-center gap-1">
                                <DocumentTextIcon className="w-3 h-3" />
                                参考来源（点击跳转）
                              </p>
                              <div className="space-y-1.5">
                                {message.references.map((ref, i) => (
                                  <button
                                    key={i}
                                    onClick={() => handleNavigateToNote(ref.conversationId)}
                                    className="w-full text-left p-2 rounded-lg bg-primary-50/50 dark:bg-primary-900/20 border border-primary-200/50 dark:border-primary-800/50 hover:bg-primary-100/50 dark:hover:bg-primary-900/30 transition-colors group"
                                  >
                                    <div className="flex items-center justify-between mb-0.5">
                                      <div className="flex items-center gap-1.5">
                                        <DocumentTextIcon className="w-3 h-3 text-primary-500" />
                                        <span className="font-medium text-xs text-primary-700 dark:text-primary-300">
                                          {ref.conversationTitle}
                                        </span>
                                      </div>
                                      <ArrowTopRightOnSquareIcon className="w-3 h-3 text-primary-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                    <p className="text-[10px] text-surface-500 line-clamp-2">{ref.snippet}</p>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                    
                    {message.role === 'user' && (
                      <div className="w-8 h-8 rounded-lg bg-primary-500 flex items-center justify-center flex-shrink-0 text-white text-xs font-semibold shadow-lg shadow-primary-500/20">
                        U
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
        
        {/* Input Area */}
        <form onSubmit={handleSubmit} className="p-4 border-t border-surface-200 dark:border-surface-700 bg-surface-50/50 dark:bg-surface-800/50">
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  !selectedSessionId
                    ? '请选择或创建一个对话...'
                    : isStreaming
                    ? '正在生成回复...'
                    : '输入你的问题，按 Enter 发送...'
                }
                disabled={!selectedSessionId || isLoading || isLoadingMessages}
                className="input pr-4 py-3 bg-white dark:bg-surface-800 shadow-sm text-sm"
              />
            </div>
            {isStreaming ? (
              <motion.button
                type="button"
                onClick={handleStopStreaming}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/20 transition-colors flex items-center gap-2"
              >
                <StopIcon className="w-4 h-4" />
                <span className="text-sm">停止</span>
              </motion.button>
            ) : (
              <motion.button
                type="submit"
                disabled={!input.trim() || !selectedSessionId || isLoading || isLoadingMessages}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="btn-primary px-4 shadow-lg shadow-primary-500/20"
              >
                <PaperAirplaneIcon className="w-4 h-4" />
              </motion.button>
            )}
          </div>
        </form>
      </motion.div>
    </div>
  );
}
