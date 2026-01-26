import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeftIcon,
  CheckIcon,
  XMarkIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { cardApi } from '../services/api';
import type { KnowledgeCard } from '../types';
import clsx from 'clsx';

export default function CardReview() {
  const navigate = useNavigate();
  const [cards, setCards] = useState<KnowledgeCard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [reviewedCount, setReviewedCount] = useState(0);
  
  useEffect(() => {
    async function fetchDueCards() {
      try {
        const res = await cardApi.getDue({ limit: 50 });
        setCards(res.data.data);
        if (res.data.data.length === 0) {
          toast.success('没有待复习的卡片！');
        }
      } catch (error) {
        toast.error('加载失败');
      } finally {
        setIsLoading(false);
      }
    }
    
    fetchDueCards();
  }, []);
  
  const currentCard = cards[currentIndex];
  
  const handleReview = async (quality: number) => {
    if (!currentCard) return;
    
    try {
      await cardApi.review(currentCard.id, quality);
      setReviewedCount(c => c + 1);
      setIsFlipped(false);
      
      if (currentIndex < cards.length - 1) {
        setCurrentIndex(i => i + 1);
      } else {
        toast.success(`复习完成！共复习 ${reviewedCount + 1} 张卡片`);
        navigate('/cards');
      }
    } catch (error) {
      toast.error('记录失败');
    }
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
      </div>
    );
  }
  
  if (cards.length === 0) {
    return (
      <div className="max-w-2xl mx-auto text-center py-12">
        <CheckIcon className="w-16 h-16 mx-auto mb-4 text-emerald-500" />
        <h2 className="text-2xl font-display font-bold mb-2">太棒了！</h2>
        <p className="text-surface-500 mb-6">没有待复习的卡片，休息一下吧</p>
        <Link to="/cards" className="btn-primary">
          返回卡片列表
        </Link>
      </div>
    );
  }
  
  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <Link
          to="/cards"
          className="flex items-center gap-2 text-surface-500 hover:text-surface-700 dark:hover:text-surface-300 transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
          返回
        </Link>
        
        <div className="flex items-center gap-4 text-sm">
          <span className="text-surface-500">
            {currentIndex + 1} / {cards.length}
          </span>
          <div className="w-32 h-2 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary-500 transition-all duration-300"
              style={{ width: `${((currentIndex + 1) / cards.length) * 100}%` }}
            />
          </div>
        </div>
      </div>
      
      {/* Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentCard.id + (isFlipped ? '-back' : '-front')}
          initial={{ opacity: 0, rotateY: -90 }}
          animate={{ opacity: 1, rotateY: 0 }}
          exit={{ opacity: 0, rotateY: 90 }}
          transition={{ duration: 0.3 }}
          className="card p-8 min-h-[300px] flex flex-col cursor-pointer"
          onClick={() => !isFlipped && setIsFlipped(true)}
        >
          {currentCard.category && (
            <div className="mb-4">
              <span
                className="badge"
                style={{ backgroundColor: currentCard.category.color + '20', color: currentCard.category.color }}
              >
                {currentCard.category.name}
              </span>
            </div>
          )}
          
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <p className="text-xs text-surface-400 uppercase tracking-wider mb-4">
                {isFlipped ? '答案' : '问题'}
              </p>
              <p className="text-xl font-medium leading-relaxed">
                {isFlipped ? currentCard.back : currentCard.front}
              </p>
            </div>
          </div>
          
          {!isFlipped && (
            <p className="text-center text-surface-400 text-sm mt-4">
              点击查看答案
            </p>
          )}
        </motion.div>
      </AnimatePresence>
      
      {/* Review buttons */}
      {isFlipped && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-6"
        >
          <p className="text-center text-surface-500 mb-4">你对这个知识点的熟悉程度？</p>
          
          <div className="grid grid-cols-4 gap-3">
            {[
              { quality: 1, label: '忘记了', color: 'bg-red-500 hover:bg-red-600', icon: XMarkIcon },
              { quality: 2, label: '困难', color: 'bg-orange-500 hover:bg-orange-600', icon: null },
              { quality: 3, label: '一般', color: 'bg-amber-500 hover:bg-amber-600', icon: null },
              { quality: 4, label: '简单', color: 'bg-emerald-500 hover:bg-emerald-600', icon: CheckIcon },
            ].map((btn) => (
              <button
                key={btn.quality}
                onClick={() => handleReview(btn.quality)}
                className={clsx(
                  'flex flex-col items-center gap-2 p-4 rounded-xl text-white transition-colors',
                  btn.color
                )}
              >
                {btn.icon ? (
                  <btn.icon className="w-6 h-6" />
                ) : (
                  <div className="w-6 h-6 flex items-center justify-center font-bold">
                    {btn.quality}
                  </div>
                )}
                <span className="text-sm">{btn.label}</span>
              </button>
            ))}
          </div>
          
          <button
            onClick={() => setIsFlipped(false)}
            className="w-full mt-4 btn-ghost"
          >
            <ArrowPathIcon className="w-5 h-5 mr-2" />
            再看一遍
          </button>
        </motion.div>
      )}
    </div>
  );
}
