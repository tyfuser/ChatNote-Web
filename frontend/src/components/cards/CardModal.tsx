import { useState, useEffect } from 'react';
import { Dialog } from '@headlessui/react';
import { XMarkIcon, TrashIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { cardApi } from '../../services/api';
import type { KnowledgeCard, Category } from '../../types';

interface CardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  card?: KnowledgeCard | null;
  categories: Category[];
  onDelete?: (id: string) => void;
}

export default function CardModal({
  isOpen,
  onClose,
  onSuccess,
  card,
  categories,
  onDelete,
}: CardModalProps) {
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  useEffect(() => {
    if (card) {
      setFront(card.front);
      setBack(card.back);
      setCategoryId(card.categoryId || '');
    } else {
      setFront('');
      setBack('');
      setCategoryId('');
    }
  }, [card, isOpen]);
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!front.trim() || !back.trim()) {
      toast.error('请填写卡片正反面内容');
      return;
    }
    
    setIsLoading(true);
    try {
      if (card) {
        await cardApi.update(card.id, { front, back, categoryId: categoryId || null });
        toast.success('更新成功');
      } else {
        await cardApi.create({ front, back, categoryId: categoryId || undefined });
        toast.success('创建成功');
      }
      onSuccess();
    } catch (error) {
      toast.error(card ? '更新失败' : '创建失败');
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleDelete = () => {
    if (card && onDelete) {
      onDelete(card.id);
      onClose();
    }
  };
  
  return (
    <Dialog open={isOpen} onClose={onClose} className="relative z-50">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <Dialog.Panel className="card w-full max-w-lg p-6">
          <div className="flex items-center justify-between mb-6">
            <Dialog.Title className="text-lg font-semibold">
              {card ? '编辑卡片' : '创建卡片'}
            </Dialog.Title>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">正面（问题/术语）</label>
              <textarea
                value={front}
                onChange={(e) => setFront(e.target.value)}
                rows={3}
                className="input resize-none"
                placeholder="输入问题或术语..."
                autoFocus
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-2">背面（答案/解释）</label>
              <textarea
                value={back}
                onChange={(e) => setBack(e.target.value)}
                rows={4}
                className="input resize-none"
                placeholder="输入答案或解释..."
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-2">分区（可选）</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="input"
              >
                <option value="">不分类</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            
            {/* Stats for existing card */}
            {card && (
              <div className="p-4 rounded-xl bg-surface-50 dark:bg-surface-700">
                <p className="text-sm text-surface-500 mb-2">复习统计</p>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-lg font-bold">{card.reviewCount}</p>
                    <p className="text-xs text-surface-500">复习次数</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold">{card.interval}</p>
                    <p className="text-xs text-surface-500">间隔天数</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold">{card.easeFactor.toFixed(1)}</p>
                    <p className="text-xs text-surface-500">难度系数</p>
                  </div>
                </div>
              </div>
            )}
            
            <div className="flex justify-between pt-4">
              <div>
                {card && onDelete && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="btn-danger"
                  >
                    <TrashIcon className="w-5 h-5 mr-2" />
                    删除
                  </button>
                )}
              </div>
              
              <div className="flex gap-3">
                <button type="button" onClick={onClose} className="btn-secondary">
                  取消
                </button>
                <button type="submit" disabled={isLoading} className="btn-primary">
                  {isLoading ? '处理中...' : card ? '更新' : '创建'}
                </button>
              </div>
            </div>
          </form>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}
