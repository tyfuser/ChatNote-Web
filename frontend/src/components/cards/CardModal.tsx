import { useState, useEffect, useCallback } from 'react';
import { Dialog } from '@headlessui/react';
import { XMarkIcon, TrashIcon, DocumentTextIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { cardApi } from '../../services/api';
import type { KnowledgeCard, Category } from '../../types';

// Draft storage key
const DRAFT_KEY_PREFIX = 'card-draft-';

interface CardDraft {
  front: string;
  back: string;
  categoryId: string;
  savedAt: number;
}

function getDraftKey(cardId?: string): string {
  return cardId ? `${DRAFT_KEY_PREFIX}${cardId}` : `${DRAFT_KEY_PREFIX}new`;
}

function saveDraft(cardId: string | undefined, draft: CardDraft): void {
  localStorage.setItem(getDraftKey(cardId), JSON.stringify(draft));
}

function loadDraft(cardId?: string): CardDraft | null {
  const data = localStorage.getItem(getDraftKey(cardId));
  if (!data) return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function clearDraft(cardId?: string): void {
  localStorage.removeItem(getDraftKey(cardId));
}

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
  const [hasDraft, setHasDraft] = useState(false);
  const [showDraftPrompt, setShowDraftPrompt] = useState(false);
  
  // Check for draft when modal opens
  useEffect(() => {
    if (isOpen) {
      const draft = loadDraft(card?.id);
      if (draft) {
        // Check if draft is different from current card
        const isDifferent = card 
          ? (draft.front !== card.front || draft.back !== card.back || draft.categoryId !== (card.categoryId || ''))
          : (draft.front || draft.back);
        
        if (isDifferent) {
          setHasDraft(true);
          setShowDraftPrompt(true);
        } else {
          // Draft is same as card, clear it
          clearDraft(card?.id);
        }
      }
      
      // Set initial values from card
      if (card) {
        setFront(card.front);
        setBack(card.back);
        setCategoryId(card.categoryId || '');
      } else {
        setFront('');
        setBack('');
        setCategoryId('');
      }
    } else {
      setShowDraftPrompt(false);
    }
  }, [card, isOpen]);
  
  // Auto-save draft on changes
  const saveDraftDebounced = useCallback(() => {
    if (!isOpen) return;
    
    const hasContent = front.trim() || back.trim();
    const hasChanged = card 
      ? (front !== card.front || back !== card.back || categoryId !== (card.categoryId || ''))
      : hasContent;
    
    if (hasChanged && hasContent) {
      saveDraft(card?.id, {
        front,
        back,
        categoryId,
        savedAt: Date.now(),
      });
      setHasDraft(true);
    }
  }, [front, back, categoryId, card, isOpen]);
  
  // Debounced auto-save
  useEffect(() => {
    const timer = setTimeout(saveDraftDebounced, 500);
    return () => clearTimeout(timer);
  }, [saveDraftDebounced]);
  
  const handleRestoreDraft = () => {
    const draft = loadDraft(card?.id);
    if (draft) {
      setFront(draft.front);
      setBack(draft.back);
      setCategoryId(draft.categoryId);
      toast.success('已恢复草稿');
    }
    setShowDraftPrompt(false);
  };
  
  const handleDiscardDraft = () => {
    clearDraft(card?.id);
    setHasDraft(false);
    setShowDraftPrompt(false);
  };
  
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
      // Clear draft on successful save
      clearDraft(card?.id);
      setHasDraft(false);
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
            {/* Draft restore prompt */}
            {showDraftPrompt && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <DocumentTextIcon className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  <span className="text-sm text-amber-700 dark:text-amber-300">
                    检测到未保存的草稿
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDiscardDraft}
                    className="text-xs px-2 py-1 rounded bg-surface-200 dark:bg-surface-600 hover:bg-surface-300 dark:hover:bg-surface-500 transition-colors"
                  >
                    丢弃
                  </button>
                  <button
                    type="button"
                    onClick={handleRestoreDraft}
                    className="text-xs px-2 py-1 rounded bg-amber-500 text-white hover:bg-amber-600 transition-colors"
                  >
                    恢复
                  </button>
                </div>
              </div>
            )}
            
            {/* Draft indicator */}
            {hasDraft && !showDraftPrompt && (
              <div className="text-xs text-surface-500 flex items-center gap-1">
                <DocumentTextIcon className="w-3.5 h-3.5" />
                草稿已自动保存
              </div>
            )}
            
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
                    <p className="text-lg font-bold">{card.reviewCount ?? 0}</p>
                    <p className="text-xs text-surface-500">复习次数</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold">{card.interval ?? 0}</p>
                    <p className="text-xs text-surface-500">间隔天数</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold">{(card.easeFactor ?? 2.5).toFixed(1)}</p>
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
