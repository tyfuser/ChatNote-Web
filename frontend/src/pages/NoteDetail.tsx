import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftIcon,
  PencilIcon,
  TrashIcon,
  ShareIcon,
  SparklesIcon,
  DocumentIcon,
  Bars3BottomLeftIcon,
  ArrowsPointingOutIcon,
  XMarkIcon,
  CheckIcon,
  EyeSlashIcon,
} from '@heroicons/react/24/outline';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import toast from 'react-hot-toast';
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from 'react-resizable-panels';
import { conversationApi, categoryApi, shareApi, cardApi, documentApi, type DocumentTask } from '../services/api';
import type { Conversation, Category, Message } from '../types';
import clsx from 'clsx';
import DocumentViewer from '../components/notes/DocumentViewer';

type ViewMode = 'split' | 'messages' | 'document';

export default function NoteDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editNote, setEditNote] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [documentTask, setDocumentTask] = useState<DocumentTask | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [selectedMessageIndex, setSelectedMessageIndex] = useState<number | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [savingMessage, setSavingMessage] = useState(false);
  
  useEffect(() => {
    async function fetchData() {
      if (!id) return;
      
      try {
        const [convRes, catRes] = await Promise.all([
          conversationApi.getOne(id),
          categoryApi.getAll(),
        ]);
        
        const conv = convRes.data.data;
        setConversation(conv);
        setCategories(catRes.data.data);
        setEditNote(conv.note || '');
        setEditCategory(conv.categoryId || '');

        // If this is a document-generated conversation, try to find the associated task
        if (conv.platform === 'document') {
          try {
            const tasksRes = await documentApi.getTasks({ limit: 50 });
            const task = tasksRes.data.data.find(
              (t: DocumentTask) => t.conversationId === id
            );
            if (task) {
              setDocumentTask(task);
            }
          } catch {
            // Document task not found, continue without it
          }
        }
      } catch (error) {
        toast.error('加载失败');
        navigate('/notes');
      } finally {
        setIsLoading(false);
      }
    }
    
    fetchData();
  }, [id, navigate]);
  
  const handleSave = async () => {
    if (!id) return;
    
    try {
      await conversationApi.update(id, {
        note: editNote,
        categoryId: editCategory || null,
      });
      
      setConversation(prev => prev ? {
        ...prev,
        note: editNote,
        categoryId: editCategory || undefined,
        category: categories.find(c => c.id === editCategory),
      } : null);
      
      setIsEditing(false);
      toast.success('保存成功');
    } catch (error) {
      toast.error('保存失败');
    }
  };
  
  const handleDelete = async () => {
    if (!id) return;
    
    if (!confirm('确定要删除这条笔记吗？')) return;
    
    try {
      await conversationApi.delete(id);
      toast.success('删除成功');
      navigate('/notes');
    } catch (error) {
      toast.error('删除失败');
    }
  };
  
  const handleShare = async () => {
    if (!conversation) return;
    
    try {
      await shareApi.create({
        type: 'conversation',
        contentId: conversation.id,
        title: conversation.title,
        description: conversation.note || undefined,
      });
      toast.success('分享成功');
    } catch (error) {
      toast.error('分享失败');
    }
  };
  
  const handleGenerateCards = async () => {
    if (!conversation) return;
    
    try {
      const res = await cardApi.generate(conversation.id, conversation.categoryId);
      toast.success(res.data.data.message || '卡片生成功能即将上线');
    } catch (error) {
      toast.error('生成失败');
    }
  };

  const handleEditMessage = (message: Message) => {
    setEditingMessageId(message.id);
    setEditingContent(message.content);
  };

  const handleSaveMessage = async () => {
    if (!editingMessageId || !conversation) return;
    
    setSavingMessage(true);
    try {
      await conversationApi.updateMessage(conversation.id, editingMessageId, editingContent);
      
      // Update local state
      setConversation({
        ...conversation,
        messages: conversation.messages.map(m =>
          m.id === editingMessageId ? { ...m, content: editingContent } : m
        ),
      });
      
      setEditingMessageId(null);
      setEditingContent('');
      toast.success('消息已更新');
    } catch (error) {
      toast.error('保存失败');
    } finally {
      setSavingMessage(false);
    }
  };

  const handleToggleExclude = async (message: Message) => {
    if (!conversation) return;
    
    try {
      const newExcluded = !message.isExcluded;
      await conversationApi.setMessageExcluded(conversation.id, message.id, newExcluded);
      
      // Update local state
      setConversation({
        ...conversation,
        messages: conversation.messages.map(m =>
          m.id === message.id ? { ...m, isExcluded: newExcluded } : m
        ),
      });
      
      toast.success(newExcluded ? '消息已排除' : '消息已恢复');
    } catch (error) {
      toast.error('操作失败');
    }
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditingContent('');
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
      </div>
    );
  }
  
  if (!conversation) {
    return null;
  }
  
  // Use full width when showing split view with document
  const useFullWidth = documentTask && viewMode !== 'messages';
  
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={useFullWidth ? 'w-full' : 'max-w-4xl mx-auto'}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <Link
          to="/notes"
          className="flex items-center gap-2 text-surface-500 hover:text-surface-700 dark:hover:text-surface-300 transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
          返回笔记
        </Link>
        
        <div className="flex items-center gap-2">
          <button onClick={handleGenerateCards} className="btn-ghost">
            <SparklesIcon className="w-5 h-5 mr-2" />
            生成卡片
          </button>
          <button onClick={handleShare} className="btn-ghost">
            <ShareIcon className="w-5 h-5 mr-2" />
            分享
          </button>
          <button onClick={() => setIsEditing(!isEditing)} className="btn-secondary">
            <PencilIcon className="w-5 h-5 mr-2" />
            编辑
          </button>
          <button onClick={handleDelete} className="btn-danger">
            <TrashIcon className="w-5 h-5" />
          </button>
        </div>
      </div>
      
      {/* Title & Meta */}
      <div className="card p-6 mb-6">
        <h1 className="text-2xl font-display font-bold mb-4">{conversation.title}</h1>
        
        <div className="flex flex-wrap items-center gap-3 text-sm text-surface-500">
          <span className="badge badge-secondary">{conversation.platform}</span>
          {conversation.category && (
            <span
              className="badge"
              style={{ backgroundColor: conversation.category.color + '20', color: conversation.category.color }}
            >
              {conversation.category.name}
            </span>
          )}
          <span>{conversation.messages.length} 条消息</span>
          <span>创建于 {new Date(conversation.createdAt).toLocaleString()}</span>
        </div>
        
        {/* Edit form */}
        {isEditing && (
          <div className="mt-6 pt-6 border-t border-surface-200 dark:border-surface-700 space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">分区</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="input"
              >
                <option value="">未分类</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-2">笔记</label>
              <textarea
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                rows={4}
                className="input resize-none"
                placeholder="添加笔记..."
              />
            </div>
            
            <div className="flex justify-end gap-2">
              <button onClick={() => setIsEditing(false)} className="btn-secondary">
                取消
              </button>
              <button onClick={handleSave} className="btn-primary">
                保存
              </button>
            </div>
          </div>
        )}
        
        {/* Note display */}
        {!isEditing && conversation.note && (
          <div className="mt-6 pt-6 border-t border-surface-200 dark:border-surface-700">
            <h3 className="text-sm font-medium text-surface-500 mb-2">笔记</h3>
            <p className="text-surface-700 dark:text-surface-300">{conversation.note}</p>
          </div>
        )}
      </div>
      
      {/* Document split view toggle */}
      {documentTask && (
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm text-surface-500">
            原始文档：{documentTask.fileName}
          </span>
          <div className="flex items-center bg-surface-100 dark:bg-surface-700 rounded-lg p-1">
            <button
              onClick={() => setViewMode('split')}
              className={`p-1.5 rounded transition-colors ${viewMode === 'split' ? 'bg-white dark:bg-surface-600 shadow-sm' : 'hover:bg-surface-200 dark:hover:bg-surface-600'}`}
              title="分栏视图"
            >
              <ArrowsPointingOutIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('messages')}
              className={`p-1.5 rounded transition-colors ${viewMode === 'messages' ? 'bg-white dark:bg-surface-600 shadow-sm' : 'hover:bg-surface-200 dark:hover:bg-surface-600'}`}
              title="仅对话"
            >
              <Bars3BottomLeftIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('document')}
              className={`p-1.5 rounded transition-colors ${viewMode === 'document' ? 'bg-white dark:bg-surface-600 shadow-sm' : 'hover:bg-surface-200 dark:hover:bg-surface-600'}`}
              title="仅文档"
            >
              <DocumentIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Content area */}
      {documentTask && viewMode !== 'messages' ? (
        // Split view or document only - tall container allows page scroll
        <div style={{ height: '1000px' }} className="mb-8">
          {viewMode === 'split' ? (
            <PanelGroup orientation="horizontal" className="h-full">
              {/* Messages panel */}
              <Panel defaultSize={40} minSize={25} className="overflow-hidden">
                <div className="h-full overflow-y-auto space-y-4 pr-2">
                  {conversation.messages.map((message, index) => (
                    <motion.div
                      key={message.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.02 }}
                      className={clsx(
                        'card p-4 transition-all group relative',
                        message.role === 'user'
                          ? 'bg-primary-50 dark:bg-primary-900/20 border-primary-100 dark:border-primary-800'
                          : '',
                        selectedMessageIndex && message.role === 'user' && message.content.includes(`第 ${selectedMessageIndex} 页`)
                          ? 'ring-2 ring-primary-500'
                          : '',
                        message.isExcluded ? 'opacity-50' : ''
                      )}
                    >
                      {/* Edit/Exclude buttons */}
                      <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleExclude(message);
                          }}
                          className={clsx(
                            'p-1 rounded hover:bg-surface-200 dark:hover:bg-surface-600',
                            message.isExcluded ? 'text-orange-500' : 'text-surface-400'
                          )}
                          title={message.isExcluded ? '恢复消息' : '排除消息'}
                        >
                          <EyeSlashIcon className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditMessage(message);
                          }}
                          className="p-1 rounded hover:bg-surface-200 dark:hover:bg-surface-600 text-surface-400"
                          title="编辑消息"
                        >
                          <PencilIcon className="w-4 h-4" />
                        </button>
                      </div>

                      {editingMessageId === message.id ? (
                        // Edit mode
                        <div className="space-y-3">
                          <textarea
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                            className="input w-full min-h-[120px] text-sm"
                            autoFocus
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={handleCancelEdit}
                              className="btn-secondary text-sm py-1 px-3"
                              disabled={savingMessage}
                            >
                              <XMarkIcon className="w-4 h-4 mr-1" />
                              取消
                            </button>
                            <button
                              onClick={handleSaveMessage}
                              className="btn-primary text-sm py-1 px-3"
                              disabled={savingMessage}
                            >
                              <CheckIcon className="w-4 h-4 mr-1" />
                              {savingMessage ? '保存中...' : '保存'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        // View mode
                        <div
                          onClick={() => {
                            // Extract page number from user message
                            if (message.role === 'user') {
                              const match = message.content.match(/第 (\d+) 页/);
                              if (match) {
                                setSelectedMessageIndex(parseInt(match[1]));
                              }
                            }
                          }}
                          className="cursor-pointer"
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={clsx(
                                'w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-medium',
                                message.role === 'user'
                                  ? 'bg-primary-500 text-white'
                                  : 'bg-surface-200 dark:bg-surface-700 text-surface-600 dark:text-surface-300'
                              )}
                            >
                              {message.role === 'user' ? 'U' : 'AI'}
                            </div>
                            
                            <div className="flex-1 min-w-0 prose-chatnote text-sm">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {message.content}
                              </ReactMarkdown>
                            </div>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  ))}
                </div>
              </Panel>
              
              <PanelResizeHandle className="w-2 mx-1 bg-surface-200 dark:bg-surface-700 hover:bg-primary-400 dark:hover:bg-primary-500 rounded-full transition-colors cursor-col-resize" />
              
              {/* Document viewer panel */}
              <Panel defaultSize={60} minSize={30}>
                <DocumentViewer
                  fileUrl={documentApi.getFileUrl(documentTask.id)}
                  fileType={documentTask.fileType}
                  currentPage={selectedMessageIndex || 1}
                  onPageChange={(page) => setSelectedMessageIndex(page)}
                  className="h-full"
                />
              </Panel>
            </PanelGroup>
          ) : (
            // Document only view
            <DocumentViewer
              fileUrl={documentApi.getFileUrl(documentTask.id)}
              fileType={documentTask.fileType}
              currentPage={selectedMessageIndex || 1}
              onPageChange={(page) => setSelectedMessageIndex(page)}
              className="h-full"
            />
          )}
        </div>
      ) : (
        // Regular messages view
        <div className="space-y-4">
          {conversation.messages.map((message, index) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className={clsx(
                'card p-5 group relative',
                message.role === 'user'
                  ? 'bg-primary-50 dark:bg-primary-900/20 border-primary-100 dark:border-primary-800'
                  : '',
                message.isExcluded ? 'opacity-50' : ''
              )}
            >
              {/* Edit/Exclude buttons */}
              <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => handleToggleExclude(message)}
                  className={clsx(
                    'p-1.5 rounded-lg transition-colors',
                    message.isExcluded 
                      ? 'text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20' 
                      : 'text-surface-400 hover:text-orange-500 hover:bg-surface-100 dark:hover:bg-surface-700'
                  )}
                  title={message.isExcluded ? '恢复消息' : '排除消息'}
                >
                  <EyeSlashIcon className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleEditMessage(message)}
                  className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-400 hover:text-primary-500 transition-colors"
                  title="编辑消息"
                >
                  <PencilIcon className="w-4 h-4" />
                </button>
              </div>

              {editingMessageId === message.id ? (
                // Edit mode
                <div className="space-y-3">
                  <div className="flex items-start gap-4">
                    <div
                      className={clsx(
                        'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-medium',
                        message.role === 'user'
                          ? 'bg-primary-500 text-white'
                          : 'bg-surface-200 dark:bg-surface-700 text-surface-600 dark:text-surface-300'
                      )}
                    >
                      {message.role === 'user' ? 'U' : 'AI'}
                    </div>
                    <div className="flex-1">
                      <textarea
                        value={editingContent}
                        onChange={(e) => setEditingContent(e.target.value)}
                        className="input w-full min-h-[150px] resize-y text-sm"
                        autoFocus
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={handleCancelEdit}
                      className="btn-secondary text-sm py-1.5 px-4"
                      disabled={savingMessage}
                    >
                      <XMarkIcon className="w-4 h-4 mr-1" />
                      取消
                    </button>
                    <button
                      onClick={handleSaveMessage}
                      className="btn-primary text-sm py-1.5 px-4"
                      disabled={savingMessage}
                    >
                      <CheckIcon className="w-4 h-4 mr-1" />
                      {savingMessage ? '保存中...' : '保存'}
                    </button>
                  </div>
                </div>
              ) : (
                // View mode
                <div className="flex items-start gap-4">
                  <div
                    className={clsx(
                      'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-medium',
                      message.role === 'user'
                        ? 'bg-primary-500 text-white'
                        : 'bg-surface-200 dark:bg-surface-700 text-surface-600 dark:text-surface-300'
                    )}
                  >
                    {message.role === 'user' ? 'U' : 'AI'}
                  </div>
                  
                  <div className={clsx('flex-1 min-w-0 prose-chatnote', message.isExcluded && 'line-through')}>
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        code({ className, children, ...props }) {
                          const match = /language-(\w+)/.exec(className || '');
                          const isInline = !match;
                          return isInline ? (
                            <code className={className} {...props}>
                              {children}
                            </code>
                          ) : (
                            <SyntaxHighlighter
                              style={oneDark}
                              language={match[1]}
                              PreTag="div"
                            >
                              {String(children).replace(/\n$/, '')}
                            </SyntaxHighlighter>
                          );
                        },
                      }}
                    >
                      {message.content}
                    </ReactMarkdown>
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
