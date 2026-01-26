import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftIcon,
  PencilIcon,
  TrashIcon,
  ShareIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import toast from 'react-hot-toast';
import { conversationApi, categoryApi, shareApi, cardApi } from '../services/api';
import type { Conversation, Category } from '../types';
import clsx from 'clsx';

export default function NoteDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editNote, setEditNote] = useState('');
  const [editCategory, setEditCategory] = useState('');
  
  useEffect(() => {
    async function fetchData() {
      if (!id) return;
      
      try {
        const [convRes, catRes] = await Promise.all([
          conversationApi.getOne(id),
          categoryApi.getAll(),
        ]);
        
        setConversation(convRes.data.data);
        setCategories(catRes.data.data);
        setEditNote(convRes.data.data.note || '');
        setEditCategory(convRes.data.data.categoryId || '');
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
  
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-4xl mx-auto"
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
      
      {/* Messages */}
      <div className="space-y-4">
        {conversation.messages.map((message, index) => (
          <motion.div
            key={message.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className={clsx(
              'card p-5',
              message.role === 'user'
                ? 'bg-primary-50 dark:bg-primary-900/20 border-primary-100 dark:border-primary-800'
                : ''
            )}
          >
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
              
              <div className="flex-1 min-w-0 prose-chatnote">
                <ReactMarkdown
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
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
