import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftIcon,
  HashtagIcon,
  HeartIcon,
  ChatBubbleLeftIcon,
  EyeIcon,
  BookmarkIcon,
  MapIcon,
  RectangleStackIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import toast from 'react-hot-toast';
import { postApi } from '../services/api';
import type { Post } from '../types';
import clsx from 'clsx';

export default function TagPosts() {
  const { tag } = useParams<{ tag: string }>();
  const navigate = useNavigate();
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  
  useEffect(() => {
    if (tag) {
      fetchPosts();
    }
  }, [tag, page]);
  
  const fetchPosts = async () => {
    setIsLoading(true);
    try {
      const res = await postApi.getAll({ tag: tag!, page, limit: 20 });
      setPosts(res.data.data);
      setTotalPages(res.data.meta?.totalPages || 1);
    } catch (error) {
      toast.error('加载失败');
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleLike = async (e: React.MouseEvent, post: Post) => {
    e.preventDefault();
    e.stopPropagation();
    
    try {
      await postApi.toggleLike(post.id);
      setPosts(prev => prev.map(p => 
        p.id === post.id
          ? { ...p, isLiked: !p.isLiked, likeCount: p.likeCount + (p.isLiked ? -1 : 1) }
          : p
      ));
    } catch (error) {
      toast.error('操作失败');
    }
  };
  
  const handleFavorite = async (e: React.MouseEvent, post: Post) => {
    e.preventDefault();
    e.stopPropagation();
    
    try {
      await postApi.toggleFavorite(post.id);
      setPosts(prev => prev.map(p => 
        p.id === post.id
          ? { ...p, isFavorited: !p.isFavorited }
          : p
      ));
      toast.success(post.isFavorited ? '已取消收藏' : '已收藏');
    } catch (error) {
      toast.error('操作失败');
    }
  };
  
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate(-1)}
          className="p-2 hover:bg-surface-100 dark:hover:bg-surface-800 rounded-lg transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>
        <div>
          <div className="flex items-center gap-2">
            <HashtagIcon className="w-6 h-6 text-primary-500" />
            <h1 className="text-2xl font-display font-bold">{tag}</h1>
          </div>
          <p className="text-surface-500">
            共 {posts.length} 个帖子使用此标签
          </p>
        </div>
      </div>
      
      {/* Posts list */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent"></div>
        </div>
      ) : posts.length > 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid gap-4"
        >
          {posts.map((post) => (
            <Link key={post.id} to={`/community/post/${post.id}`}>
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="card-hover p-5"
              >
                <div className="flex items-start gap-4">
                  {/* Author avatar */}
                  {post.user.avatar ? (
                    <img
                      src={post.user.avatar}
                      alt={post.user.name}
                      className="w-10 h-10 rounded-full"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-primary-500 flex items-center justify-center text-white font-medium">
                      {post.user.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="font-medium">{post.user.name}</span>
                      <span className="text-surface-400">·</span>
                      <span className="text-sm text-surface-500">
                        {new Date(post.createdAt).toLocaleDateString()}
                      </span>
                      
                      {post.embeddedNotes && post.embeddedNotes.length > 0 && (
                        <span className="badge badge-primary text-xs flex items-center gap-1">
                          <MapIcon className="w-3 h-3" />
                          {post.embeddedNotes.length}
                        </span>
                      )}
                      {post.embeddedCards && post.embeddedCards.length > 0 && (
                        <span className="badge bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 text-xs flex items-center gap-1">
                          <RectangleStackIcon className="w-3 h-3" />
                          {post.embeddedCards.length}
                        </span>
                      )}
                    </div>
                    
                    <h3 className="font-semibold text-lg mb-1">{post.title}</h3>
                    {post.content && (
                      <p className="text-surface-500 text-sm line-clamp-2">{post.content}</p>
                    )}
                    
                    {/* Stats */}
                    <div className="flex items-center gap-4 mt-3 text-sm text-surface-500">
                      <button
                        onClick={(e) => handleLike(e, post)}
                        className={clsx(
                          'flex items-center gap-1 transition-colors',
                          post.isLiked ? 'text-red-500' : 'hover:text-red-500'
                        )}
                      >
                        {post.isLiked ? (
                          <HeartSolidIcon className="w-4 h-4" />
                        ) : (
                          <HeartIcon className="w-4 h-4" />
                        )}
                        {post.likeCount}
                      </button>
                      
                      <span className="flex items-center gap-1">
                        <ChatBubbleLeftIcon className="w-4 h-4" />
                        {post._count?.comments || 0}
                      </span>
                      
                      <span className="flex items-center gap-1">
                        <EyeIcon className="w-4 h-4" />
                        {post.viewCount}
                      </span>
                      
                      <button
                        onClick={(e) => handleFavorite(e, post)}
                        className={clsx(
                          'flex items-center gap-1 transition-colors ml-auto',
                          post.isFavorited ? 'text-primary-500' : 'hover:text-primary-500'
                        )}
                      >
                        <BookmarkIcon className={clsx('w-4 h-4', post.isFavorited && 'fill-current')} />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </Link>
          ))}
        </motion.div>
      ) : (
        <div className="card p-12 text-center">
          <HashtagIcon className="w-16 h-16 mx-auto mb-4 text-surface-300" />
          <h3 className="text-lg font-semibold mb-2">暂无帖子</h3>
          <p className="text-surface-500">
            还没有人使用 #{tag} 标签发布帖子
          </p>
        </div>
      )}
      
      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="btn-secondary"
          >
            上一页
          </button>
          <span className="flex items-center px-4 text-surface-500">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="btn-secondary"
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
}
