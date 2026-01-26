import { useState, useEffect } from 'react';
import { Dialog, Tab } from '@headlessui/react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  XMarkIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  UserIcon,
  SparklesIcon,
  ClockIcon,
  ArrowDownTrayIcon,
} from '@heroicons/react/24/outline';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';
import { conversationApi, generatedNoteApi } from '../../services/api';
import type { Category, Conversation, GeneratedNote } from '../../types';

interface CategoryDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  category: Category | null;
}

export default function CategoryDetailModal({
  isOpen,
  onClose,
  category,
}: CategoryDetailModalProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [generatedNotes, setGeneratedNotes] = useState<GeneratedNote[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedConversations, setExpandedConversations] = useState<Set<string>>(new Set());
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
  const [selectedTab, setSelectedTab] = useState(0);

  useEffect(() => {
    if (isOpen && category) {
      fetchData();
    }
  }, [isOpen, category]);

  const fetchData = async () => {
    if (!category) return;
    
    setIsLoading(true);
    try {
      const [convRes, notesRes] = await Promise.all([
        conversationApi.getAll({ categoryId: category.id, limit: 100, includeMessages: true }),
        generatedNoteApi.getAll({ categoryId: category.id }),
      ]);
      
      setConversations(convRes.data.data || []);
      setGeneratedNotes(notesRes.data.data || []);
    } catch (error) {
      toast.error('加载数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleConversation = (id: string) => {
    setExpandedConversations((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleNote = (id: string) => {
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const exportNoteAsMarkdown = (note: GeneratedNote) => {
    const content = `# ${note.categoryName}

> 生成时间：${new Date(note.createdAt).toLocaleString('zh-CN')}
> 包含对话：${note.conversationCount} 个
> AI 模型：${note.model}

---

${note.markdown}
`;

    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.categoryName}_${new Date(note.createdAt).toLocaleDateString('zh-CN').replace(/\//g, '-')}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success('已导出 Markdown 文件');
  };

  const platformNames: Record<string, string> = {
    doubao: '豆包',
    chatgpt: 'ChatGPT',
    gemini: 'Gemini',
    claude: 'Claude',
    other: '其他',
  };

  if (!category) return null;

  return (
    <Dialog open={isOpen} onClose={onClose} className="relative z-50">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />

      <div className="fixed inset-0 flex items-center justify-center p-4">
        <Dialog.Panel className="card w-full max-w-4xl max-h-[85vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-surface-200 dark:border-surface-700">
            <div className="flex items-center gap-4">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: category.color + '20' }}
              >
                <div
                  className="w-6 h-6 rounded-full"
                  style={{ backgroundColor: category.color }}
                />
              </div>
              <div>
                <Dialog.Title className="text-xl font-semibold">
                  {category.name}
                </Dialog.Title>
                <p className="text-sm text-surface-500">
                  {category._count?.conversations || 0} 篇对话 · {generatedNotes.length} 份笔记
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          {/* Tabs */}
          <Tab.Group selectedIndex={selectedTab} onChange={setSelectedTab}>
            <Tab.List className="flex gap-4 px-6 pt-4 border-b border-surface-200 dark:border-surface-700">
              <Tab
                className={({ selected }) =>
                  `pb-3 px-2 text-sm font-medium border-b-2 transition-colors ${
                    selected
                      ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                      : 'border-transparent text-surface-500 hover:text-surface-700 dark:hover:text-surface-300'
                  }`
                }
              >
                <div className="flex items-center gap-2">
                  <ChatBubbleLeftRightIcon className="w-4 h-4" />
                  原始对话 ({conversations.length})
                </div>
              </Tab>
              <Tab
                className={({ selected }) =>
                  `pb-3 px-2 text-sm font-medium border-b-2 transition-colors ${
                    selected
                      ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                      : 'border-transparent text-surface-500 hover:text-surface-700 dark:hover:text-surface-300'
                  }`
                }
              >
                <div className="flex items-center gap-2">
                  <DocumentTextIcon className="w-4 h-4" />
                  生成笔记 ({generatedNotes.length})
                </div>
              </Tab>
            </Tab.List>

            {/* Content */}
            <Tab.Panels className="flex-1 overflow-y-auto">
              {isLoading ? (
                <div className="flex items-center justify-center py-20">
                  <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent"></div>
                </div>
              ) : (
                <>
                  {/* Conversations Tab */}
                  <Tab.Panel className="p-6 space-y-4">
                    {conversations.length === 0 ? (
                      <div className="text-center py-12 text-surface-500">
                        <ChatBubbleLeftRightIcon className="w-12 h-12 mx-auto mb-3 opacity-50" />
                        <p>该分区暂无对话</p>
                      </div>
                    ) : (
                      conversations.map((conv) => (
                        <div
                          key={conv.id}
                          className="border border-surface-200 dark:border-surface-700 rounded-xl overflow-hidden"
                        >
                          {/* Conversation Header */}
                          <button
                            onClick={() => toggleConversation(conv.id)}
                            className="w-full flex items-center justify-between p-4 hover:bg-surface-50 dark:hover:bg-surface-700/50 transition-colors"
                          >
                            <div className="flex items-center gap-3 text-left">
                              <span className="text-xs px-2 py-1 rounded-full bg-surface-100 dark:bg-surface-700">
                                {platformNames[conv.platform] || conv.platform}
                              </span>
                              <span className="font-medium">{conv.title}</span>
                              <span className="text-xs text-surface-400">
                                {conv._count?.messages || conv.messages?.length || 0} 条消息
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-xs text-surface-400">
                                {new Date(conv.updatedAt).toLocaleDateString('zh-CN')}
                              </span>
                              {expandedConversations.has(conv.id) ? (
                                <ChevronDownIcon className="w-5 h-5 text-surface-400" />
                              ) : (
                                <ChevronRightIcon className="w-5 h-5 text-surface-400" />
                              )}
                            </div>
                          </button>

                          {/* Expanded Messages */}
                          <AnimatePresence>
                            {expandedConversations.has(conv.id) && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="border-t border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/50">
                                  <div className="max-h-96 overflow-y-auto p-4 space-y-4">
                                    {conv.messages && conv.messages.length > 0 ? (
                                      conv.messages.map((msg, idx) => (
                                        <div
                                          key={idx}
                                          className={`flex gap-3 ${
                                            msg.role === 'user' ? 'flex-row-reverse' : ''
                                          }`}
                                        >
                                          <div
                                            className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                                              msg.role === 'user'
                                                ? 'bg-primary-100 dark:bg-primary-900/30'
                                                : 'bg-emerald-100 dark:bg-emerald-900/30'
                                            }`}
                                          >
                                            {msg.role === 'user' ? (
                                              <UserIcon className="w-4 h-4 text-primary-600 dark:text-primary-400" />
                                            ) : (
                                              <SparklesIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                            )}
                                          </div>
                                          <div
                                            className={`flex-1 max-w-[85%] ${
                                              msg.role === 'user' ? 'text-right' : ''
                                            }`}
                                          >
                                            <div
                                              className={`inline-block p-3 rounded-xl text-sm ${
                                                msg.role === 'user'
                                                  ? 'bg-primary-500 text-white'
                                                  : 'bg-white dark:bg-surface-700 border border-surface-200 dark:border-surface-600'
                                              }`}
                                            >
                                              <div className="whitespace-pre-wrap break-words">
                                                {msg.content}
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      ))
                                    ) : (
                                      <p className="text-center text-surface-400 text-sm py-4">
                                        暂无消息内容
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      ))
                    )}
                  </Tab.Panel>

                  {/* Generated Notes Tab */}
                  <Tab.Panel className="p-6 space-y-4">
                    {generatedNotes.length === 0 ? (
                      <div className="text-center py-12 text-surface-500">
                        <DocumentTextIcon className="w-12 h-12 mx-auto mb-3 opacity-50" />
                        <p>该分区暂无生成的笔记</p>
                        <p className="text-sm mt-1">点击「生成笔记」按钮来创建</p>
                      </div>
                    ) : (
                      generatedNotes.map((note) => (
                        <div
                          key={note.id}
                          className="border border-surface-200 dark:border-surface-700 rounded-xl overflow-hidden"
                        >
                          {/* Note Header */}
                          <div className="flex items-center justify-between p-4 bg-surface-50 dark:bg-surface-700/50">
                            <button
                              onClick={() => toggleNote(note.id)}
                              className="flex items-center gap-3 text-left flex-1"
                            >
                              <div className="flex items-center gap-2 text-surface-500">
                                <ClockIcon className="w-4 h-4" />
                                <span className="text-sm">
                                  {new Date(note.createdAt).toLocaleString('zh-CN')}
                                </span>
                              </div>
                              <span className="text-xs px-2 py-1 rounded-full bg-surface-200 dark:bg-surface-600">
                                {note.conversationCount} 篇对话
                              </span>
                              <span className="text-xs text-surface-400">
                                {note.model}
                              </span>
                              {expandedNotes.has(note.id) ? (
                                <ChevronDownIcon className="w-5 h-5 text-surface-400 ml-auto" />
                              ) : (
                                <ChevronRightIcon className="w-5 h-5 text-surface-400 ml-auto" />
                              )}
                            </button>
                            <button
                              onClick={() => exportNoteAsMarkdown(note)}
                              className="ml-3 p-2 rounded-lg hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
                              title="导出 Markdown"
                            >
                              <ArrowDownTrayIcon className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Expanded Note Content */}
                          <AnimatePresence>
                            {expandedNotes.has(note.id) && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="border-t border-surface-200 dark:border-surface-700 p-4 max-h-[500px] overflow-y-auto prose-chatnote">
                                  <ReactMarkdown>{note.markdown}</ReactMarkdown>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      ))
                    )}
                  </Tab.Panel>
                </>
              )}
            </Tab.Panels>
          </Tab.Group>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}
