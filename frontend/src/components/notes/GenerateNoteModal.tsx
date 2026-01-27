import { useState, useEffect, useRef } from 'react';
import { Dialog } from '@headlessui/react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  XMarkIcon,
  SparklesIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  DocumentTextIcon,
  ArrowDownTrayIcon,
  ChevronDownIcon,
  CpuChipIcon,
  RectangleStackIcon,
  StopIcon,
} from '@heroicons/react/24/outline';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';
import { generatedNoteApi, categoryApi, settingsApi, cardApi } from '../../services/api';
import type { Category, GeneratedNote } from '../../types';
import CardReviewModal from './CardReviewModal';
import MindmapView from './MindmapView';

interface AIModel {
  id: string;
  name: string;
}

interface KnowledgeCard {
  title: string;
  content: string;
  tags: string[];
  conversationIds: string[];
  isCustom?: boolean;
}

interface Conversation {
  id: string;
  title: string;
  messages: Array<{
    role: string;
    content: string;
  }>;
}

const AI_PROVIDERS = [
  { id: 'openai', name: 'OpenAI' },
  { id: 'anthropic', name: 'Anthropic (Claude)' },
  { id: 'google', name: 'Google (Gemini)' },
  { id: 'deepseek', name: 'DeepSeek' },
];

interface GenerateNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialCategoryId?: string;
}

type GenerationState = 'idle' | 'selecting' | 'generating' | 'reviewing' | 'success' | 'error';

export default function GenerateNoteModal({
  isOpen,
  onClose,
  onSuccess,
  initialCategoryId,
}: GenerateNoteModalProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialCategoryId || '');
  const [state, setState] = useState<GenerationState>('idle');
  const [generatedNote, setGeneratedNote] = useState<GeneratedNote | null>(null);
  const [error, setError] = useState('');
  const [isLoading] = useState(false);
  
  // Streaming state
  const [streamingMarkdown, setStreamingMarkdown] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  
  // Generated cards and conversations for review
  const [generatedCards, setGeneratedCards] = useState<KnowledgeCard[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [savedCardsCount, setSavedCardsCount] = useState(0);
  
  // AI configuration state
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [models, setModels] = useState<AIModel[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [hasUserSettings, setHasUserSettings] = useState(false);

  // Fetch categories and AI settings when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchCategories();
      loadAISettings();
      if (initialCategoryId) {
        setSelectedCategoryId(initialCategoryId);
      }
    }
  }, [isOpen, initialCategoryId]);

  const fetchCategories = async () => {
    try {
      const res = await categoryApi.getAll();
      setCategories(res.data.data);
    } catch (err) {
      toast.error('加载分区失败');
    }
  };

  const loadAISettings = async () => {
    try {
      const res = await settingsApi.getAISettings();
      if (res.data.data?.provider && res.data.data?.selectedModel) {
        setSelectedProvider(res.data.data.provider);
        setSelectedModel(res.data.data.selectedModel);
        setHasUserSettings(true);
        // Fetch models for the user's provider
        fetchModels(res.data.data.provider);
      }
    } catch (err) {
      console.error('Failed to load AI settings:', err);
    }
  };

  const fetchModels = async (provider: string) => {
    if (!provider) return;
    
    setIsLoadingModels(true);
    try {
      // Get full settings to have the API key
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

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    toast('已停止生成');
  };

  const handleGenerate = async () => {
    if (!selectedCategoryId) {
      toast.error('请选择一个分区');
      return;
    }

    setState('generating');
    setError('');
    setStreamingMarkdown('');
    setIsStreaming(true);

    // Pass AI config if selected
    const aiConfig = selectedProvider && selectedModel 
      ? { provider: selectedProvider, model: selectedModel }
      : undefined;
    
    // Store final data from streaming
    let finalMarkdown = '';
    let finalNoteId = '';
    let finalCards: KnowledgeCard[] = [];
    let finalConversations: Conversation[] = [];
    let finalProvider = '';
    let finalModel = '';
    
    // Use streaming API
    abortControllerRef.current = generatedNoteApi.generateStream(
      selectedCategoryId,
      {
        onChunk: (content) => {
          setStreamingMarkdown((prev) => prev + content);
          finalMarkdown += content;
        },
        onMindmapDone: (markdown) => {
          console.log('[GenerateNoteModal] Mindmap streaming complete, length:', markdown.length);
          finalMarkdown = markdown;
        },
        onCards: (cards) => {
          console.log('[GenerateNoteModal] Received', cards?.length || 0, 'cards');
          if (cards) {
            finalCards = cards;
          }
        },
        onDone: (data) => {
          console.log('[GenerateNoteModal] Generation complete:', data);
          setIsStreaming(false);
          abortControllerRef.current = null;
          
          if (data.noteId) {
            finalNoteId = data.noteId;
            finalProvider = data.provider || '';
            finalModel = data.model || '';
          }
          if (data.conversations) {
            finalConversations = data.conversations;
          }
          
          // Create the generated note object
          const generatedNoteData = {
            id: finalNoteId,
            categoryId: selectedCategoryId,
            categoryName: selectedCategory?.name || '',
            markdown: finalMarkdown,
            conversationCount: finalConversations.length,
            provider: finalProvider,
            model: finalModel,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          } as GeneratedNote;
          
          setGeneratedNote(generatedNoteData);
          
          // Check if we have cards to review
          if (finalCards.length > 0) {
            console.log('[GenerateNoteModal] Opening card review with', finalCards.length, 'cards');
            setGeneratedCards(finalCards);
            setConversations(finalConversations);
            setState('reviewing');
          } else {
            console.log('[GenerateNoteModal] No cards, going to success');
            setState('success');
            onSuccess?.();
          }
        },
        onError: (errorMsg) => {
          console.error('[GenerateNoteModal] Streaming error:', errorMsg);
          setIsStreaming(false);
          abortControllerRef.current = null;
          setError(errorMsg);
          setState('error');
        },
      },
      aiConfig
    );
  };

  const handleCardReviewComplete = async (selectedCards: KnowledgeCard[]) => {
    if (selectedCards.length > 0 && generatedNote?.id) {
      try {
        // Save selected cards
        await cardApi.batchSave({
          categoryId: selectedCategoryId,
          generatedNoteId: generatedNote.id,
          cards: selectedCards,
        });
        setSavedCardsCount(selectedCards.length);
        toast.success(`已保存 ${selectedCards.length} 张知识卡片`);
      } catch (err) {
        console.error('Failed to save cards:', err);
        toast.error('保存卡片失败');
      }
    }
    
    setState('success');
    onSuccess?.();
  };

  const handleSkipCardReview = () => {
    setState('success');
    onSuccess?.();
  };

  const handleClose = () => {
    // Stop any ongoing stream
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    
    setState('idle');
    setSelectedCategoryId(initialCategoryId || '');
    setGeneratedNote(null);
    setGeneratedCards([]);
    setConversations([]);
    setSavedCardsCount(0);
    setError('');
    setStreamingMarkdown('');
    setIsStreaming(false);
    onClose();
  };

  const handleExportMarkdown = () => {
    if (!generatedNote) return;

    const content = `# ${generatedNote.categoryName}

> 生成时间：${new Date(generatedNote.createdAt).toLocaleString('zh-CN')}
> 包含对话：${generatedNote.conversationCount} 个
> AI 模型：${generatedNote.model}

---

${generatedNote.markdown}
`;

    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${generatedNote.categoryName}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success('已导出 Markdown 文件');
  };

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);

  return (
    <>
      <Dialog open={isOpen && state !== 'reviewing'} onClose={handleClose} className="relative z-50">
        <div className="fixed inset-0 bg-black/50" aria-hidden="true" />

        <div className="fixed inset-0 flex items-center justify-center p-4">
          <Dialog.Panel className={`card w-full ${state === 'generating' ? 'max-w-4xl' : 'max-w-2xl'} max-h-[85vh] overflow-hidden flex flex-col transition-all duration-300`}>
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-surface-200 dark:border-surface-700">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center">
                  <SparklesIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <Dialog.Title className="text-lg font-semibold">
                    AI 笔记生成
                  </Dialog.Title>
                  <p className="text-sm text-surface-500">
                    根据分区内的对话生成结构化笔记和知识卡片
                  </p>
                </div>
              </div>
              <button
                onClick={handleClose}
                className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6">
              <AnimatePresence mode="wait">
                {/* Category Selection */}
                {(state === 'idle' || state === 'selecting') && (
                  <motion.div
                    key="select"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        选择要生成笔记的分区
                      </label>
                      <select
                        value={selectedCategoryId}
                        onChange={(e) => setSelectedCategoryId(e.target.value)}
                        className="input"
                      >
                        <option value="">请选择分区...</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}{' '}
                            {cat._count?.conversations
                              ? `(${cat._count.conversations} 篇对话)`
                              : '(无对话)'}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedCategory && (
                      <div className="p-4 rounded-xl bg-surface-50 dark:bg-surface-700/50">
                        <div className="flex items-center gap-3 mb-2">
                          <div
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: selectedCategory.color }}
                          />
                          <span className="font-medium">{selectedCategory.name}</span>
                        </div>
                        <p className="text-sm text-surface-500">
                          包含 {selectedCategory._count?.conversations || 0} 篇对话，
                          将基于这些对话内容生成结构化笔记和知识卡片。
                        </p>
                      </div>
                    )}

                    {/* AI Configuration */}
                    <div className="p-4 rounded-xl bg-surface-50 dark:bg-surface-700/50 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-medium text-surface-700 dark:text-surface-300">
                        <CpuChipIcon className="w-4 h-4" />
                        AI 模型设置
                        {hasUserSettings && (
                          <span className="text-xs text-surface-500 font-normal">
                            (已加载您的默认配置)
                          </span>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-surface-500 mb-1">服务商</label>
                          <div className="relative">
                            <select
                              value={selectedProvider}
                              onChange={(e) => handleProviderChange(e.target.value)}
                              className="input text-sm appearance-none pr-8"
                            >
                              <option value="">使用默认</option>
                              {AI_PROVIDERS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400 pointer-events-none" />
                          </div>
                        </div>
                        
                        <div>
                          <label className="block text-xs text-surface-500 mb-1">模型</label>
                          <div className="relative">
                            <select
                              value={selectedModel}
                              onChange={(e) => setSelectedModel(e.target.value)}
                              className="input text-sm appearance-none pr-8"
                              disabled={isLoadingModels || !selectedProvider}
                            >
                              <option value="">
                                {isLoadingModels ? '加载中...' : '使用默认'}
                              </option>
                              {models.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}
                                </option>
                              ))}
                              {selectedModel && !models.find(m => m.id === selectedModel) && (
                                <option value={selectedModel}>{selectedModel}</option>
                              )}
                            </select>
                            <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400 pointer-events-none" />
                          </div>
                        </div>
                      </div>
                      
                      {!hasUserSettings && (
                        <p className="text-xs text-surface-500">
                          提示：您可以在「设置」中配置默认 AI 服务商和模型
                        </p>
                      )}
                    </div>

                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
                      <p className="text-sm text-amber-800 dark:text-amber-200">
                        <strong>提示：</strong>生成完成后，您可以逐张审核知识卡片，选择保留或跳过。
                        支持编辑卡片内容和插入自定义卡片。
                      </p>
                    </div>
                  </motion.div>
                )}

                {/* Generating State with Streaming Mindmap */}
                {state === 'generating' && (
                  <motion.div
                    key="generating"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="flex flex-col h-full"
                  >
                    {/* Header with status */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center">
                          <SparklesIcon className="w-5 h-5 text-white animate-pulse" />
                        </div>
                        <div>
                          <h3 className="font-semibold">
                            {isStreaming ? '正在生成思维导图...' : '正在处理卡片...'}
                          </h3>
                          <p className="text-sm text-surface-500">
                            AI 正在分析「{selectedCategory?.name}」分区的对话内容
                          </p>
                        </div>
                      </div>
                      {isStreaming && (
                        <button
                          onClick={handleStopGeneration}
                          className="btn-secondary text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                        >
                          <StopIcon className="w-4 h-4 mr-1.5" />
                          停止生成
                        </button>
                      )}
                    </div>
                    
                    {/* Streaming Mindmap */}
                    {streamingMarkdown ? (
                      <div className="flex-1 min-h-[400px] rounded-xl overflow-hidden border border-surface-200 dark:border-surface-700">
                        <MindmapView
                          markdown={streamingMarkdown}
                          title={selectedCategory?.name || '思维导图'}
                          isStreaming={isStreaming}
                        />
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center min-h-[300px]">
                        <div className="relative mb-6">
                          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center">
                            <ArrowPathIcon className="w-8 h-8 text-white animate-spin" />
                          </div>
                        </div>
                        <p className="text-surface-500">正在连接 AI 服务...</p>
                      </div>
                    )}
                    
                    {/* Progress indicator */}
                    {!isStreaming && streamingMarkdown && (
                      <div className="mt-4 flex items-center justify-center gap-2 text-sm text-surface-500">
                        <ArrowPathIcon className="w-4 h-4 animate-spin" />
                        思维导图已生成，正在生成知识卡片...
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Success State */}
                {state === 'success' && generatedNote && (
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-4"
                  >
                    <div className="flex items-center gap-3 p-4 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
                      <CheckCircleIcon className="w-6 h-6 text-green-600 dark:text-green-400 flex-shrink-0" />
                      <div>
                        <p className="font-medium text-green-800 dark:text-green-200">
                          生成完成！
                        </p>
                        <p className="text-sm text-green-600 dark:text-green-300">
                          基于 {generatedNote.conversationCount} 篇对话生成
                          {savedCardsCount > 0 && ` · 保存了 ${savedCardsCount} 张知识卡片`}
                        </p>
                      </div>
                    </div>

                    {savedCardsCount > 0 && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800">
                        <RectangleStackIcon className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                        <span className="text-sm text-purple-700 dark:text-purple-300">
                          {savedCardsCount} 张知识卡片已保存到卡片库
                        </span>
                      </div>
                    )}

                    <div className="border border-surface-200 dark:border-surface-700 rounded-xl overflow-hidden">
                      <div className="p-4 bg-surface-50 dark:bg-surface-700/50 border-b border-surface-200 dark:border-surface-700 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <DocumentTextIcon className="w-5 h-5 text-surface-500" />
                          <span className="font-medium">{generatedNote.categoryName}</span>
                        </div>
                        <button
                          onClick={handleExportMarkdown}
                          className="btn-secondary text-sm py-1.5"
                        >
                          <ArrowDownTrayIcon className="w-4 h-4 mr-1.5" />
                          导出 Markdown
                        </button>
                      </div>
                      <div className="p-4 max-h-[400px] overflow-y-auto prose-chatnote">
                        <ReactMarkdown>{generatedNote.markdown}</ReactMarkdown>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Error State */}
                {state === 'error' && (
                  <motion.div
                    key="error"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="flex flex-col items-center justify-center py-12"
                  >
                    <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mb-4">
                      <ExclamationCircleIcon className="w-8 h-8 text-red-600 dark:text-red-400" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">生成失败</h3>
                    <p className="text-surface-500 text-center mb-4">{error}</p>
                    <button
                      onClick={() => setState('idle')}
                      className="btn-secondary"
                    >
                      重新选择
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer */}
            {(state === 'idle' || state === 'selecting') && (
              <div className="flex justify-end gap-3 p-6 border-t border-surface-200 dark:border-surface-700">
                <button onClick={handleClose} className="btn-secondary">
                  取消
                </button>
                <button
                  onClick={handleGenerate}
                  disabled={!selectedCategoryId || isLoading}
                  className="btn-primary"
                >
                  <SparklesIcon className="w-5 h-5 mr-2" />
                  开始生成
                </button>
              </div>
            )}

            {state === 'success' && (
              <div className="flex justify-end gap-3 p-6 border-t border-surface-200 dark:border-surface-700">
                <button onClick={handleClose} className="btn-primary">
                  完成
                </button>
              </div>
            )}
          </Dialog.Panel>
        </div>
      </Dialog>

      {/* Card Review Modal */}
      <CardReviewModal
        isOpen={state === 'reviewing'}
        onClose={handleSkipCardReview}
        cards={generatedCards}
        conversations={conversations}
        onComplete={handleCardReviewComplete}
        categoryName={selectedCategory?.name}
      />
    </>
  );
}
