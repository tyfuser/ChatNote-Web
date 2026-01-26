import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  DocumentTextIcon,
  RectangleStackIcon,
  SparklesIcon,
  ArrowTrendingUpIcon,
  ClockIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import { useAuthStore } from '../stores/authStore';
import { conversationApi, cardApi, categoryApi } from '../services/api';
import type { Conversation, CardReviewStats, Category } from '../types';

export default function Dashboard() {
  const { user } = useAuthStore();
  const [stats, setStats] = useState<CardReviewStats | null>(null);
  const [recentNotes, setRecentNotes] = useState<Conversation[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  useEffect(() => {
    async function fetchData() {
      try {
        const [statsRes, notesRes, categoriesRes] = await Promise.all([
          cardApi.getStats(),
          conversationApi.getAll({ limit: 5 }),
          categoryApi.getAll(),
        ]);
        
        setStats(statsRes.data.data);
        setRecentNotes(notesRes.data.data);
        setCategories(categoriesRes.data.data);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setIsLoading(false);
      }
    }
    
    fetchData();
  }, []);
  
  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return '早上好';
    if (hour < 18) return '下午好';
    return '晚上好';
  };
  
  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };
  
  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 },
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
      </div>
    );
  }
  
  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-8">
      {/* Welcome section */}
      <motion.div variants={item}>
        <h1 className="text-3xl font-display font-bold">
          {greeting()}，{user?.name}
        </h1>
        <p className="text-surface-500 mt-1">
          今天也是积累知识的好日子
        </p>
      </motion.div>
      
      {/* Stats cards */}
      <motion.div variants={item} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
              <DocumentTextIcon className="w-6 h-6 text-primary-600 dark:text-primary-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{user?._count?.conversations || 0}</p>
              <p className="text-sm text-surface-500">笔记总数</p>
            </div>
          </div>
        </div>
        
        <div className="card p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
              <RectangleStackIcon className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats?.total || 0}</p>
              <p className="text-sm text-surface-500">知识卡片</p>
            </div>
          </div>
        </div>
        
        <div className="card p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <ClockIcon className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats?.dueNow || 0}</p>
              <p className="text-sm text-surface-500">待复习</p>
            </div>
          </div>
        </div>
        
        <div className="card p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center">
              <ArrowTrendingUpIcon className="w-6 h-6 text-violet-600 dark:text-violet-400" />
            </div>
            <div>
              <p className="text-2xl font-bold">{stats?.reviewedToday || 0}</p>
              <p className="text-sm text-surface-500">今日已复习</p>
            </div>
          </div>
        </div>
      </motion.div>
      
      {/* Quick actions */}
      {(stats?.dueNow ?? 0) > 0 && (
        <motion.div variants={item}>
          <Link
            to="/cards/review"
            className="card p-6 flex items-center justify-between hover:border-primary-300 dark:hover:border-primary-700 transition-colors group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl gradient-primary flex items-center justify-center">
                <SparklesIcon className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="font-semibold">开始今日复习</h3>
                <p className="text-sm text-surface-500">
                  有 {stats?.dueNow} 张卡片等待复习
                </p>
              </div>
            </div>
            <ArrowRightIcon className="w-5 h-5 text-surface-400 group-hover:text-primary-500 group-hover:translate-x-1 transition-all" />
          </Link>
        </motion.div>
      )}
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent notes */}
        <motion.div variants={item}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">最近笔记</h2>
            <Link to="/notes" className="text-sm link">
              查看全部
            </Link>
          </div>
          
          <div className="card divide-y divide-surface-100 dark:divide-surface-700">
            {recentNotes.length > 0 ? (
              recentNotes.map((note) => (
                <Link
                  key={note.id}
                  to={`/notes/${note.id}`}
                  className="flex items-center gap-4 p-4 hover:bg-surface-50 dark:hover:bg-surface-700/50 transition-colors"
                >
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: note.category?.color || '#a8a29e' }}
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium truncate">{note.title}</h3>
                    <p className="text-sm text-surface-500">
                      {note.category?.name || '未分类'} · {note._count?.messages || 0} 条消息
                    </p>
                  </div>
                </Link>
              ))
            ) : (
              <div className="p-8 text-center text-surface-500">
                <DocumentTextIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p>暂无笔记</p>
                <Link to="/notes" className="text-sm link mt-2 inline-block">
                  同步插件数据
                </Link>
              </div>
            )}
          </div>
        </motion.div>
        
        {/* Categories */}
        <motion.div variants={item}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">知识分区</h2>
            <Link to="/notes" className="text-sm link">
              管理分区
            </Link>
          </div>
          
          <div className="card p-4">
            {categories.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {categories.slice(0, 6).map((category) => (
                  <Link
                    key={category.id}
                    to={`/notes?categoryId=${category.id}`}
                    className="flex items-center gap-3 p-3 rounded-xl hover:bg-surface-50 dark:hover:bg-surface-700/50 transition-colors"
                  >
                    <div
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{category.name}</p>
                      <p className="text-xs text-surface-500">
                        {category._count?.conversations || 0} 篇笔记
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-surface-500">
                <p>暂无分区</p>
                <p className="text-sm mt-1">创建分区来组织你的笔记</p>
              </div>
            )}
          </div>
        </motion.div>
      </div>
      
      {/* AI Assistant promotion */}
      <motion.div variants={item}>
        <Link
          to="/ai"
          className="block card overflow-hidden group hover:shadow-lg transition-all"
        >
          <div className="relative p-6" style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)' }}>
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
                  <SparklesIcon className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-white">AI 智能助手</h3>
                  <p className="text-white/80">
                    基于你的笔记回答问题，引用来源清晰可查
                  </p>
                </div>
              </div>
              <ArrowRightIcon className="w-6 h-6 text-white group-hover:translate-x-1 transition-transform" />
            </div>
            {/* Decorative elements */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
            <div className="absolute bottom-0 left-1/4 w-24 h-24 bg-white/5 rounded-full translate-y-1/2" />
          </div>
        </Link>
      </motion.div>
    </motion.div>
  );
}
