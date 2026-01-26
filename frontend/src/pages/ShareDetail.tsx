import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftIcon,
  HeartIcon,
  BookmarkIcon,
  ChatBubbleLeftIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import toast from 'react-hot-toast';
import { shareApi } from '../services/api';
import type { Share, Comment } from '../types';
import { useAuthStore } from '../stores/authStore';
import clsx from 'clsx';

export default function ShareDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [share, setShare] = useState<Share | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  useEffect(() => {
    async function fetchShare() {
      if (!id) return;
      
      try {
        const res = await shareApi.getOne(id);
        setShare(res.data.data);
      } catch (error) {
        toast.error('加载失败');
        navigate('/community');
      } finally {
        setIsLoading(false);
      }
    }
    
    fetchShare();
  }, [id, navigate]);
  
  const handleLike = async () => {
    if (!share) return;
    
    try {
      await shareApi.toggleLike(share.id);
      setShare(prev => prev ? {
        ...prev,
        isLiked: !prev.isLiked,
        likeCount: prev.likeCount + (prev.isLiked ? -1 : 1),
      } : null);
    } catch (error) {
      toast.error('操作失败');
    }
  };
  
  const handleFavorite = async () => {
    if (!share) return;
    
    try {
      await shareApi.toggleFavorite(share.id);
      setShare(prev => prev ? { ...prev, isFavorited: !prev.isFavorited } : null);
      toast.success(share.isFavorited ? '已取消收藏' : '已收藏');
    } catch (error) {
      toast.error('操作失败');
    }
  };
  
  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!share || !comment.trim()) return;
    
    setIsSubmitting(true);
    try {
      const res = await shareApi.addComment(share.id, comment);
      setShare(prev => prev ? {
        ...prev,
        comments: [res.data.data, ...(prev.comments || [])],
      } : null);
      setComment('');
      toast.success('评论成功');
    } catch (error) {
      toast.error('评论失败');
    } finally {
      setIsSubmitting(false);
    }
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
      </div>
    );
  }
  
  if (!share) return null;
  
  const shareWithComments = share as Share & { comments?: Comment[] };
  
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-4xl mx-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <Link
          to="/community"
          className="flex items-center gap-2 text-surface-500 hover:text-surface-700 dark:hover:text-surface-300 transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
          返回社区
        </Link>
        
        <div className="flex items-center gap-2">
          <button
            onClick={handleLike}
            className={clsx(
              'btn flex items-center gap-2',
              share.isLiked ? 'text-red-500' : 'btn-ghost'
            )}
          >
            {share.isLiked ? (
              <HeartSolidIcon className="w-5 h-5" />
            ) : (
              <HeartIcon className="w-5 h-5" />
            )}
            {share.likeCount}
          </button>
          
          <button
            onClick={handleFavorite}
            className={clsx(
              'btn flex items-center gap-2',
              share.isFavorited ? 'text-primary-500' : 'btn-ghost'
            )}
          >
            <BookmarkIcon className={clsx('w-5 h-5', share.isFavorited && 'fill-current')} />
            收藏
          </button>
        </div>
      </div>
      
      {/* Author & Title */}
      <div className="card p-6 mb-6">
        <div className="flex items-center gap-4 mb-4">
          {share.user.avatar ? (
            <img
              src={share.user.avatar}
              alt={share.user.name}
              className="w-12 h-12 rounded-full"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-primary-500 flex items-center justify-center text-white font-medium text-lg">
              {share.user.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <p className="font-medium">{share.user.name}</p>
            <p className="text-sm text-surface-500">
              {new Date(share.createdAt).toLocaleString()}
            </p>
          </div>
        </div>
        
        <h1 className="text-2xl font-display font-bold mb-2">{share.title}</h1>
        {share.description && (
          <p className="text-surface-600 dark:text-surface-400">{share.description}</p>
        )}
      </div>
      
      {/* Content */}
      {share.type === 'conversation' && share.conversation && (
        <div className="space-y-4 mb-8">
          {share.conversation.messages.map((message, index) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              className={clsx(
                'card p-5',
                message.role === 'user'
                  ? 'bg-primary-50 dark:bg-primary-900/20'
                  : ''
              )}
            >
              <div className="flex items-start gap-4">
                <div
                  className={clsx(
                    'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-medium',
                    message.role === 'user'
                      ? 'bg-primary-500 text-white'
                      : 'bg-surface-200 dark:bg-surface-700'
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
      )}
      
      {share.type === 'card' && share.card && (
        <div className="card p-8 mb-8">
          <div className="space-y-6">
            <div>
              <p className="text-xs text-surface-400 uppercase tracking-wider mb-2">问题</p>
              <p className="text-lg">{share.card.front}</p>
            </div>
            <hr className="border-surface-200 dark:border-surface-700" />
            <div>
              <p className="text-xs text-surface-400 uppercase tracking-wider mb-2">答案</p>
              <p className="text-lg">{share.card.back}</p>
            </div>
          </div>
        </div>
      )}
      
      {/* Comments */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-6">
          <ChatBubbleLeftIcon className="w-5 h-5" />
          评论 ({share._count?.comments || 0})
        </h2>
        
        {/* Comment form */}
        {user && (
          <form onSubmit={handleSubmitComment} className="mb-6">
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="写下你的评论..."
              rows={3}
              className="input resize-none mb-3"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!comment.trim() || isSubmitting}
                className="btn-primary"
              >
                {isSubmitting ? '发送中...' : '发表评论'}
              </button>
            </div>
          </form>
        )}
        
        {/* Comments list */}
        <div className="space-y-4">
          {shareWithComments.comments && shareWithComments.comments.length > 0 ? (
            shareWithComments.comments.map((c) => (
              <div key={c.id} className="flex gap-3">
                {c.user.avatar ? (
                  <img
                    src={c.user.avatar}
                    alt={c.user.name}
                    className="w-8 h-8 rounded-full"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-surface-200 dark:bg-surface-700 flex items-center justify-center text-sm font-medium">
                    {c.user.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm">{c.user.name}</span>
                    <span className="text-xs text-surface-500">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-surface-700 dark:text-surface-300">{c.content}</p>
                </div>
              </div>
            ))
          ) : (
            <p className="text-center text-surface-500 py-4">暂无评论</p>
          )}
        </div>
      </div>
    </motion.div>
  );
}
