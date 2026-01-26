import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeftIcon,
  HeartIcon,
  ChatBubbleLeftIcon,
  EyeIcon,
  BookmarkIcon,
  MapIcon,
  RectangleStackIcon,
  DocumentDuplicateIcon,
  ShareIcon,
  PencilIcon,
  TrashIcon,
  ArrowDownTrayIcon,
  FolderIcon,
  InboxIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { postApi, forkApi, categoryApi } from '../services/api';
import type { Post, Category } from '../types';
import { useAuthStore } from '../stores/authStore';
import MindmapView from '../components/notes/MindmapView';

export default function PostDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  
  const [post, setPost] = useState<Post | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [showForkModal, setShowForkModal] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [forkingItems, setForkingItems] = useState<{ noteIds: string[]; cardIds: string[]; categoryIds: (string | null)[] }>({ noteIds: [], cardIds: [], categoryIds: [] });
  const [isForking, setIsForking] = useState(false);
  
  useEffect(() => {
    if (id) {
      fetchPost();
      fetchCategories();
    }
  }, [id]);
  
  const fetchPost = async () => {
    setIsLoading(true);
    try {
      const res = await postApi.getOne(id!);
      setPost(res.data.data);
    } catch (error) {
      toast.error('加载失败');
      navigate('/community');
    } finally {
      setIsLoading(false);
    }
  };
  
  const fetchCategories = async () => {
    try {
      const res = await categoryApi.getAll();
      setCategories(res.data.data || []);
    } catch (error) {
      console.error('Failed to load categories:', error);
    }
  };
  
  const handleLike = async () => {
    if (!post) return;
    
    try {
      await postApi.toggleLike(post.id);
      setPost(prev => prev ? {
        ...prev,
        isLiked: !prev.isLiked,
        likeCount: prev.likeCount + (prev.isLiked ? -1 : 1),
      } : null);
    } catch (error) {
      toast.error('操作失败');
    }
  };
  
  const handleFavorite = async () => {
    if (!post) return;
    
    try {
      await postApi.toggleFavorite(post.id);
      setPost(prev => prev ? {
        ...prev,
        isFavorited: !prev.isFavorited,
      } : null);
      toast.success(post.isFavorited ? '已取消收藏' : '已收藏');
    } catch (error) {
      toast.error('操作失败');
    }
  };
  
  const handleSubmitComment = async () => {
    if (!commentText.trim() || !post) return;
    
    setIsSubmittingComment(true);
    try {
      const res = await postApi.addComment(post.id, commentText);
      setPost(prev => prev ? {
        ...prev,
        comments: [res.data.data, ...(prev.comments || [])],
        _count: { 
          likes: prev._count?.likes || 0,
          favorites: prev._count?.favorites || 0,
          comments: (prev._count?.comments || 0) + 1 
        },
      } : null);
      setCommentText('');
      toast.success('评论成功');
    } catch (error) {
      toast.error('评论失败');
    } finally {
      setIsSubmittingComment(false);
    }
  };
  
  const handleDeletePost = async () => {
    if (!post || !confirm('确定要删除这个帖子吗？')) return;
    
    try {
      await postApi.delete(post.id);
      toast.success('帖子已删除');
      navigate('/community');
    } catch (error) {
      toast.error('删除失败');
    }
  };
  
  const handleOpenForkModal = () => {
    if (!post?.allowFork) {
      toast.error('此帖子不允许复制内容');
      return;
    }
    
    // Pre-select all items
    setForkingItems({
      noteIds: post.embeddedNotes?.map(n => n.generatedNoteId) || [],
      cardIds: post.embeddedCards?.map(c => c.cardId) || [],
      categoryIds: post.embeddedCategories?.map(c => c.categoryId) || [],
    });
    setShowForkModal(true);
  };
  
  const handleFork = async () => {
    if (!post || (forkingItems.noteIds.length === 0 && forkingItems.cardIds.length === 0 && forkingItems.categoryIds.length === 0)) {
      toast.error('请选择要导入的内容');
      return;
    }
    
    setIsForking(true);
    try {
      const res = await forkApi.batchFork(post.id, {
        noteIds: forkingItems.noteIds,
        cardIds: forkingItems.cardIds,
        categoryIds: forkingItems.categoryIds,
        categoryId: selectedCategoryId || undefined,
      });
      
      toast.success(res.data.data.message);
      setShowForkModal(false);
      
      // Update fork count
      setPost(prev => prev ? {
        ...prev,
        forkCount: prev.forkCount + forkingItems.noteIds.length + forkingItems.cardIds.length,
      } : null);
    } catch (error: any) {
      toast.error(error.message || '导入失败');
    } finally {
      setIsForking(false);
    }
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent"></div>
      </div>
    );
  }
  
  if (!post) {
    return null;
  }
  
  const isOwner = user?.id === post.user.id;
  
  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate(-1)}
          className="p-2 hover:bg-surface-100 dark:hover:bg-surface-800 rounded-lg transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold">{post.title}</h1>
        </div>
        
        {isOwner && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate(`/community/edit/${post.id}`)}
              className="btn-secondary text-sm"
            >
              <PencilIcon className="w-4 h-4 mr-1" />
              编辑
            </button>
            <button
              onClick={handleDeletePost}
              className="btn-secondary text-sm text-red-500 hover:text-red-600"
            >
              <TrashIcon className="w-4 h-4 mr-1" />
              删除
            </button>
          </div>
        )}
      </div>
      
      {/* Author info */}
      <div className="card p-4 mb-6">
        <div className="flex items-center gap-3">
          {post.user.avatar ? (
            <img
              src={post.user.avatar}
              alt={post.user.name}
              className="w-12 h-12 rounded-full"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-primary-500 flex items-center justify-center text-white font-medium text-lg">
              {post.user.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex-1">
            <p className="font-medium">{post.user.name}</p>
            <p className="text-sm text-surface-500">
              发布于 {new Date(post.createdAt).toLocaleString()}
            </p>
          </div>
          
          {/* Stats */}
          <div className="flex items-center gap-4 text-sm text-surface-500">
            <span className="flex items-center gap-1">
              <EyeIcon className="w-4 h-4" />
              {post.viewCount}
            </span>
            <span className="flex items-center gap-1">
              <HeartIcon className="w-4 h-4" />
              {post.likeCount}
            </span>
            <span className="flex items-center gap-1">
              <DocumentDuplicateIcon className="w-4 h-4" />
              {post.forkCount}
            </span>
          </div>
        </div>
        
        {/* Tags */}
        {post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-surface-200 dark:border-surface-700">
            {post.tags.map((tag) => (
              <Link
                key={tag.name}
                to={`/community?tag=${tag.name}`}
                className="text-sm text-primary-600 dark:text-primary-400 hover:underline"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        )}
      </div>
      
      {/* Content */}
      <div className="card p-6 mb-6">
        <div className="prose dark:prose-invert max-w-none">
          <ReactMarkdown>{post.content}</ReactMarkdown>
        </div>
      </div>
      
      {/* Embedded Notes */}
      {post.embeddedNotes && post.embeddedNotes.length > 0 && (
        <div className="space-y-4 mb-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <MapIcon className="w-5 h-5 text-primary-500" />
            思维导图 ({post.embeddedNotes.length})
          </h2>
          {post.embeddedNotes.map((embed) => (
            <div key={embed.generatedNoteId} className="card overflow-hidden">
              <div className="p-4 border-b border-surface-200 dark:border-surface-700 flex items-center justify-between">
                <div>
                  <h3 className="font-medium">{embed.generatedNote?.categoryName || '思维导图'}</h3>
                  <p className="text-sm text-surface-500">
                    {embed.generatedNote?.conversationCount} 个对话 · 
                    {embed.generatedNote?.createdAt && new Date(embed.generatedNote.createdAt).toLocaleDateString()}
                  </p>
                </div>
                {post.allowFork && (
                  <button
                    onClick={() => {
                      setForkingItems({ noteIds: [embed.generatedNoteId], cardIds: [], categoryIds: [] });
                      setShowForkModal(true);
                    }}
                    className="btn-secondary text-sm"
                  >
                    <ArrowDownTrayIcon className="w-4 h-4 mr-1" />
                    导入
                  </button>
                )}
              </div>
              {embed.generatedNote?.markdown && (
                <div className="h-[400px]">
                  <MindmapView markdown={embed.generatedNote.markdown} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      
      {/* Embedded Cards */}
      {post.embeddedCards && post.embeddedCards.length > 0 && (
        <div className="space-y-4 mb-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <RectangleStackIcon className="w-5 h-5 text-emerald-500" />
            知识卡片 ({post.embeddedCards.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {post.embeddedCards.map((embed) => (
              <motion.div
                key={embed.cardId}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="card p-4"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="font-medium text-primary-600 dark:text-primary-400">
                    {embed.card?.front}
                  </p>
                  {post.allowFork && (
                    <button
                      onClick={() => {
                        setForkingItems({ noteIds: [], cardIds: [embed.cardId], categoryIds: [] });
                        setShowForkModal(true);
                      }}
                      className="p-1.5 hover:bg-surface-100 dark:hover:bg-surface-700 rounded text-surface-400 hover:text-primary-500"
                      title="导入卡片"
                    >
                      <ArrowDownTrayIcon className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-surface-600 dark:text-surface-400">
                  {embed.card?.back}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      )}
      
      {/* Embedded Categories */}
      {post.embeddedCategories && post.embeddedCategories.length > 0 && (
        <div className="space-y-4 mb-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <FolderIcon className="w-5 h-5 text-amber-500" />
            分区 ({post.embeddedCategories.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {post.embeddedCategories.map((embed) => {
              const isUncategorized = embed.categoryId === null;
              return (
                <motion.div
                  key={embed.categoryId || 'uncategorized'}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div 
                        className="w-10 h-10 rounded-lg flex items-center justify-center"
                        style={{ 
                          backgroundColor: isUncategorized 
                            ? '#F3F4F6' 
                            : `${embed.category?.color || '#6366f1'}20` 
                        }}
                      >
                        {isUncategorized ? (
                          <InboxIcon className="w-5 h-5 text-surface-500" />
                        ) : (
                          <FolderIcon 
                            className="w-5 h-5" 
                            style={{ color: embed.category?.color || '#6366f1' }}
                          />
                        )}
                      </div>
                      <div>
                        <p className="font-medium">
                          {isUncategorized ? '未分区对话' : embed.category?.name}
                        </p>
                        <p className="text-sm text-surface-500">
                          {embed.category?._count?.conversations || 0} 个对话 · 
                          {embed.category?._count?.cards || 0} 个卡片
                        </p>
                      </div>
                    </div>
                    {post.allowFork && (
                      <button
                        onClick={() => {
                          setForkingItems({ noteIds: [], cardIds: [], categoryIds: [embed.categoryId] });
                          setShowForkModal(true);
                        }}
                        className="p-1.5 hover:bg-surface-100 dark:hover:bg-surface-700 rounded text-surface-400 hover:text-amber-500"
                        title="导入分区"
                      >
                        <ArrowDownTrayIcon className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {embed.category?.description && (
                    <p className="text-sm text-surface-500 mt-2">
                      {embed.category.description}
                    </p>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
      
      {/* Actions bar */}
      <div className="card p-4 mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={handleLike}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-lg transition-colors',
              post.isLiked
                ? 'bg-red-50 dark:bg-red-900/20 text-red-500'
                : 'hover:bg-surface-100 dark:hover:bg-surface-700'
            )}
          >
            {post.isLiked ? (
              <HeartSolidIcon className="w-5 h-5" />
            ) : (
              <HeartIcon className="w-5 h-5" />
            )}
            <span>{post.likeCount}</span>
          </button>
          
          <button
            onClick={handleFavorite}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-lg transition-colors',
              post.isFavorited
                ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-500'
                : 'hover:bg-surface-100 dark:hover:bg-surface-700'
            )}
          >
            <BookmarkIcon className={clsx('w-5 h-5', post.isFavorited && 'fill-current')} />
            <span>收藏</span>
          </button>
          
          {post.allowFork && (post.embeddedNotes?.length || post.embeddedCards?.length || post.embeddedCategories?.length) ? (
            <button
              onClick={handleOpenForkModal}
              className="flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
            >
              <ArrowDownTrayIcon className="w-5 h-5" />
              <span>导入全部</span>
            </button>
          ) : null}
          
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              toast.success('链接已复制');
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors ml-auto"
          >
            <ShareIcon className="w-5 h-5" />
            <span>分享</span>
          </button>
        </div>
      </div>
      
      {/* Comments */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <ChatBubbleLeftIcon className="w-5 h-5" />
          评论 ({post._count?.comments || 0})
        </h2>
        
        {/* Comment input */}
        <div className="mb-6">
          <textarea
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="发表你的评论..."
            className="input resize-none mb-2"
            rows={3}
          />
          <div className="flex justify-end">
            <button
              onClick={handleSubmitComment}
              disabled={!commentText.trim() || isSubmittingComment}
              className="btn-primary"
            >
              {isSubmittingComment ? '发布中...' : '发布评论'}
            </button>
          </div>
        </div>
        
        {/* Comments list */}
        {post.comments && post.comments.length > 0 ? (
          <div className="space-y-4">
            {post.comments.map((comment) => (
              <div key={comment.id} className="flex gap-3">
                {comment.user.avatar ? (
                  <img
                    src={comment.user.avatar}
                    alt={comment.user.name}
                    className="w-8 h-8 rounded-full"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-surface-200 dark:bg-surface-700 flex items-center justify-center text-sm">
                    {comment.user.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm">{comment.user.name}</span>
                    <span className="text-xs text-surface-500">
                      {new Date(comment.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-surface-700 dark:text-surface-300">
                    {comment.content}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-center text-surface-500 py-8">暂无评论</p>
        )}
      </div>
      
      {/* Fork Modal */}
      {showForkModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowForkModal(false)}>
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-surface-800 rounded-2xl shadow-2xl w-full max-w-lg p-6 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold mb-4">选择要导入的内容</h2>
            
            {/* Selectable Notes */}
            {post.embeddedNotes && post.embeddedNotes.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium flex items-center gap-2">
                    <MapIcon className="w-4 h-4 text-primary-500" />
                    思维导图
                  </h3>
                  <button
                    onClick={() => {
                      const allNoteIds = post.embeddedNotes!.map(n => n.generatedNoteId);
                      const allSelected = allNoteIds.every(id => forkingItems.noteIds.includes(id));
                      setForkingItems(prev => ({
                        ...prev,
                        noteIds: allSelected ? [] : allNoteIds,
                      }));
                    }}
                    className="text-xs text-primary-600 hover:text-primary-700"
                  >
                    {post.embeddedNotes.every(n => forkingItems.noteIds.includes(n.generatedNoteId)) ? '取消全选' : '全选'}
                  </button>
                </div>
                <div className="space-y-2">
                  {post.embeddedNotes.map((embed) => {
                    const isSelected = forkingItems.noteIds.includes(embed.generatedNoteId);
                    return (
                      <label
                        key={embed.generatedNoteId}
                        className={clsx(
                          'flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all',
                          isSelected
                            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                            : 'border-surface-200 dark:border-surface-700 hover:border-primary-400'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            setForkingItems(prev => ({
                              ...prev,
                              noteIds: isSelected
                                ? prev.noteIds.filter(id => id !== embed.generatedNoteId)
                                : [...prev.noteIds, embed.generatedNoteId],
                            }));
                          }}
                          className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{embed.generatedNote?.categoryName || '思维导图'}</p>
                          <p className="text-xs text-surface-500">
                            {embed.generatedNote?.conversationCount} 个对话
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            
            {/* Selectable Cards */}
            {post.embeddedCards && post.embeddedCards.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium flex items-center gap-2">
                    <RectangleStackIcon className="w-4 h-4 text-emerald-500" />
                    知识卡片
                  </h3>
                  <button
                    onClick={() => {
                      const allCardIds = post.embeddedCards!.map(c => c.cardId);
                      const allSelected = allCardIds.every(id => forkingItems.cardIds.includes(id));
                      setForkingItems(prev => ({
                        ...prev,
                        cardIds: allSelected ? [] : allCardIds,
                      }));
                    }}
                    className="text-xs text-primary-600 hover:text-primary-700"
                  >
                    {post.embeddedCards.every(c => forkingItems.cardIds.includes(c.cardId)) ? '取消全选' : '全选'}
                  </button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {post.embeddedCards.map((embed) => {
                    const isSelected = forkingItems.cardIds.includes(embed.cardId);
                    return (
                      <label
                        key={embed.cardId}
                        className={clsx(
                          'flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all',
                          isSelected
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20'
                            : 'border-surface-200 dark:border-surface-700 hover:border-emerald-400'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            setForkingItems(prev => ({
                              ...prev,
                              cardIds: isSelected
                                ? prev.cardIds.filter(id => id !== embed.cardId)
                                : [...prev.cardIds, embed.cardId],
                            }));
                          }}
                          className="w-4 h-4 rounded border-surface-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm line-clamp-1">{embed.card?.front}</p>
                          <p className="text-xs text-surface-500 line-clamp-1">{embed.card?.back}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            
            {/* Selectable Categories */}
            {post.embeddedCategories && post.embeddedCategories.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium flex items-center gap-2">
                    <FolderIcon className="w-4 h-4 text-amber-500" />
                    分区
                  </h3>
                  <button
                    onClick={() => {
                      const allCategoryIds = post.embeddedCategories!.map(c => c.categoryId);
                      const allSelected = allCategoryIds.every(id => 
                        forkingItems.categoryIds.includes(id)
                      );
                      setForkingItems(prev => ({
                        ...prev,
                        categoryIds: allSelected ? [] : allCategoryIds,
                      }));
                    }}
                    className="text-xs text-primary-600 hover:text-primary-700"
                  >
                    {post.embeddedCategories.every(c => forkingItems.categoryIds.includes(c.categoryId)) ? '取消全选' : '全选'}
                  </button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {post.embeddedCategories.map((embed) => {
                    const isUncategorized = embed.categoryId === null;
                    const isSelected = forkingItems.categoryIds.includes(embed.categoryId);
                    return (
                      <label
                        key={embed.categoryId || 'uncategorized'}
                        className={clsx(
                          'flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all',
                          isSelected
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/20'
                            : 'border-surface-200 dark:border-surface-700 hover:border-amber-400'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            setForkingItems(prev => ({
                              ...prev,
                              categoryIds: isSelected
                                ? prev.categoryIds.filter(id => id !== embed.categoryId)
                                : [...prev.categoryIds, embed.categoryId],
                            }));
                          }}
                          className="w-4 h-4 rounded border-surface-300 text-amber-600 focus:ring-amber-500"
                        />
                        <div className="flex items-center gap-2">
                          {isUncategorized ? (
                            <InboxIcon className="w-4 h-4 text-surface-500" />
                          ) : (
                            <FolderIcon 
                              className="w-4 h-4" 
                              style={{ color: embed.category?.color || '#6366f1' }}
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm">
                              {isUncategorized ? '未分区对话' : embed.category?.name}
                            </p>
                            <p className="text-xs text-surface-500">
                              {embed.category?._count?.conversations || 0} 个对话
                            </p>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            
            {/* Target Category selection */}
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">选择目标分区</label>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="input"
              >
                <option value="">自动创建分区</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            
            {/* Summary */}
            <div className="mb-4 p-3 bg-surface-50 dark:bg-surface-700 rounded-lg">
              <p className="text-sm text-surface-600 dark:text-surface-400">
                已选择 {forkingItems.noteIds.length} 个思维导图、{forkingItems.cardIds.length} 个知识卡片和 {forkingItems.categoryIds.length} 个分区
              </p>
            </div>
            
            {/* Actions */}
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowForkModal(false)}
                className="btn-secondary"
              >
                取消
              </button>
              <button
                onClick={handleFork}
                disabled={isForking || (forkingItems.noteIds.length === 0 && forkingItems.cardIds.length === 0 && forkingItems.categoryIds.length === 0)}
                className="btn-primary"
              >
                {isForking ? '导入中...' : '确认导入'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
