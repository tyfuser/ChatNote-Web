import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  PlusIcon,
  MagnifyingGlassIcon,
  ClockIcon,
  ArrowPathIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { cardApi, categoryApi } from '../services/api';
import type { KnowledgeCard, CardReviewStats, Category } from '../types';
import CardModal from '../components/cards/CardModal';

export default function Cards() {
  const [cards, setCards] = useState<KnowledgeCard[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [stats, setStats] = useState<CardReviewStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingCard, setEditingCard] = useState<KnowledgeCard | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  
  const fetchData = async () => {
    setIsLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (search) params.search = search;
      if (selectedCategory) params.categoryId = selectedCategory;
      
      const [cardsRes, statsRes, categoriesRes] = await Promise.all([
        cardApi.getAll(params),
        cardApi.getStats(),
        categoryApi.getAll(),
      ]);
      
      setCards(cardsRes.data.data);
      setTotalPages(cardsRes.data.meta?.totalPages || 1);
      setStats(statsRes.data.data);
      setCategories(categoriesRes.data.data);
    } catch (error) {
      toast.error('加载失败');
    } finally {
      setIsLoading(false);
    }
  };
  
  useEffect(() => {
    fetchData();
  }, [page, selectedCategory]);
  
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchData();
  };
  
  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这张卡片吗？')) return;
    
    try {
      await cardApi.delete(id);
      toast.success('删除成功');
      fetchData();
    } catch (error) {
      toast.error('删除失败');
    }
  };
  
  const openEditModal = (card: KnowledgeCard) => {
    setEditingCard(card);
    setShowModal(true);
  };
  
  const openCreateModal = () => {
    setEditingCard(null);
    setShowModal(true);
  };
  
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold">知识卡片</h1>
          <p className="text-surface-500">使用间隔重复法复习你的知识</p>
        </div>
        
        <button onClick={openCreateModal} className="btn-primary">
          <PlusIcon className="w-5 h-5 mr-2" />
          创建卡片
        </button>
      </div>
      
      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="card p-4">
            <p className="text-2xl font-bold">{stats.total}</p>
            <p className="text-sm text-surface-500">卡片总数</p>
          </div>
          <div className="card p-4">
            <p className="text-2xl font-bold text-amber-500">{stats.dueNow}</p>
            <p className="text-sm text-surface-500">待复习</p>
          </div>
          <div className="card p-4">
            <p className="text-2xl font-bold text-emerald-500">{stats.reviewedToday}</p>
            <p className="text-sm text-surface-500">今日已复习</p>
          </div>
          <div className="card p-4">
            <p className="text-2xl font-bold text-blue-500">{stats.newCards}</p>
            <p className="text-sm text-surface-500">新卡片</p>
          </div>
        </div>
      )}
      
      {/* Review CTA */}
      {(stats?.dueNow ?? 0) > 0 && (
        <Link
          to="/cards/review"
          className="card p-6 flex items-center justify-between bg-gradient-to-r from-primary-500 to-primary-600 text-white hover:from-primary-600 hover:to-primary-700 transition-all group"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center">
              <SparklesIcon className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-lg">开始复习</h3>
              <p className="text-primary-100">{stats?.dueNow} 张卡片等待复习</p>
            </div>
          </div>
          <ArrowPathIcon className="w-6 h-6 group-hover:rotate-180 transition-transform duration-500" />
        </Link>
      )}
      
      {/* Filters */}
      <div className="card p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <form onSubmit={handleSearch} className="flex-1">
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-surface-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索卡片..."
                className="input pl-12"
              />
            </div>
          </form>
          
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
            className="input py-2 w-full sm:w-48"
          >
            <option value="">全部分区</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      
      {/* Cards grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent"></div>
        </div>
      ) : cards.length > 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {cards.map((card) => (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="card-hover p-5 flex flex-col"
              onClick={() => openEditModal(card)}
            >
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-3">
                  {card.category && (
                    <span
                      className="badge text-xs"
                      style={{ backgroundColor: card.category.color + '20', color: card.category.color }}
                    >
                      {card.category.name}
                    </span>
                  )}
                  {card.nextReviewAt && new Date(card.nextReviewAt) <= new Date() && (
                    <span className="badge badge-primary text-xs">
                      <ClockIcon className="w-3 h-3 mr-1" />
                      待复习
                    </span>
                  )}
                </div>
                
                <h3 className="font-medium mb-2 line-clamp-3">{card.front}</h3>
                <p className="text-sm text-surface-500 line-clamp-2">{card.back}</p>
              </div>
              
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-surface-100 dark:border-surface-700 text-xs text-surface-500">
                <span>复习 {card.reviewCount} 次</span>
                <span>间隔 {card.interval} 天</span>
              </div>
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <div className="card p-12 text-center">
          <SparklesIcon className="w-16 h-16 mx-auto mb-4 text-surface-300" />
          <h3 className="text-lg font-semibold mb-2">暂无卡片</h3>
          <p className="text-surface-500 mb-4">
            创建知识卡片来帮助你记忆重要内容
          </p>
          <button onClick={openCreateModal} className="btn-primary">
            <PlusIcon className="w-5 h-5 mr-2" />
            创建卡片
          </button>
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
      
      {/* Card Modal */}
      <CardModal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingCard(null);
        }}
        onSuccess={() => {
          setShowModal(false);
          setEditingCard(null);
          fetchData();
        }}
        card={editingCard}
        categories={categories}
        onDelete={handleDelete}
      />
    </div>
  );
}
