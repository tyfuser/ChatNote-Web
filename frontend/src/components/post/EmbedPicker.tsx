import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  XMarkIcon,
  MagnifyingGlassIcon,
  MapIcon,
  RectangleStackIcon,
  CheckIcon,
  FolderIcon,
  InboxIcon,
} from '@heroicons/react/24/outline';
import { generatedNoteApi, cardApi, categoryApi, conversationApi } from '../../services/api';
import type { GeneratedNote, KnowledgeCard, Category } from '../../types';

// Category with uncategorized support
interface CategoryOption {
  id: string;
  name: string;
  color: string;
  description?: string;
  isUncategorized?: boolean;
  _count?: {
    conversations: number;
    cards: number;
  };
}

interface EmbedPickerProps {
  type: 'note' | 'card' | 'category';
  onSelect: (items: any[]) => void;
  onClose: () => void;
  excludeIds?: string[];
  multiSelect?: boolean;
}

export default function EmbedPicker({ 
  type, 
  onSelect, 
  onClose, 
  excludeIds = [],
  multiSelect = true,
}: EmbedPickerProps) {
  const [items, setItems] = useState<(GeneratedNote | KnowledgeCard | CategoryOption)[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  useEffect(() => {
    loadItems();
  }, [type]);
  
  const loadItems = async () => {
    setIsLoading(true);
    try {
      if (type === 'note') {
        const res = await generatedNoteApi.getAll({ limit: 100 });
        setItems(res.data.data || []);
      } else if (type === 'card') {
        const res = await cardApi.getAll({ limit: 100 });
        setItems(res.data.data || []);
      } else if (type === 'category') {
        // Load categories and check for uncategorized conversations
        const [catRes, uncatRes] = await Promise.all([
          categoryApi.getAll(),
          conversationApi.getAll({ limit: 1, categoryId: 'null' }),
        ]);
        
        const categories: CategoryOption[] = (catRes.data.data || []).map((cat: Category) => ({
          id: cat.id,
          name: cat.name,
          color: cat.color,
          description: cat.description,
          _count: cat._count,
        }));
        
        // Add uncategorized option if there are uncategorized conversations
        const uncatCount = uncatRes.data.meta?.total || 0;
        if (uncatCount > 0) {
          categories.unshift({
            id: 'uncategorized',
            name: '未分区对话',
            color: '#9CA3AF',
            isUncategorized: true,
            _count: {
              conversations: uncatCount,
              cards: 0,
            },
          });
        }
        
        setItems(categories);
      }
    } catch (error) {
      console.error('Failed to load items:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  const filteredItems = items.filter(item => {
    const itemId = type === 'category' ? (item as CategoryOption).id : item.id;
    if (excludeIds.includes(itemId)) return false;
    
    const searchLower = search.toLowerCase();
    if (type === 'note') {
      const note = item as GeneratedNote;
      return note.categoryName.toLowerCase().includes(searchLower);
    } else if (type === 'card') {
      const card = item as KnowledgeCard;
      return (
        card.front.toLowerCase().includes(searchLower) ||
        card.back.toLowerCase().includes(searchLower)
      );
    } else {
      const cat = item as CategoryOption;
      return (
        cat.name.toLowerCase().includes(searchLower) ||
        (cat.description?.toLowerCase().includes(searchLower) ?? false)
      );
    }
  });
  
  const getItemId = (item: GeneratedNote | KnowledgeCard | CategoryOption): string => {
    if (type === 'category') {
      return (item as CategoryOption).id;
    }
    return item.id;
  };
  
  const toggleSelect = (id: string) => {
    if (multiSelect) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }
        return next;
      });
    } else {
      const item = items.find(i => getItemId(i) === id);
      if (item) {
        onSelect([item]);
      }
    }
  };
  
  const handleSelectAll = () => {
    const filteredIds = filteredItems.map(item => getItemId(item));
    if (selectedIds.size === filteredIds.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredIds));
    }
  };
  
  const handleConfirm = () => {
    const selectedItems = items.filter(item => selectedIds.has(getItemId(item)));
    onSelect(selectedItems);
  };
  
  const isAllSelected = filteredItems.length > 0 && selectedIds.size === filteredItems.length;
  
  const getTypeLabel = () => {
    switch (type) {
      case 'note': return '思维导图';
      case 'card': return '知识卡片';
      case 'category': return '分区';
    }
  };
  
  const getTypeIcon = () => {
    switch (type) {
      case 'note': return <MapIcon className="w-5 h-5 text-primary-500" />;
      case 'card': return <RectangleStackIcon className="w-5 h-5 text-emerald-500" />;
      case 'category': return <FolderIcon className="w-5 h-5 text-amber-500" />;
    }
  };
  
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-white dark:bg-surface-800 rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-surface-200 dark:border-surface-700">
            <div className="flex items-center gap-2">
              {getTypeIcon()}
              <h2 className="text-lg font-semibold">
                选择{getTypeLabel()}
              </h2>
              {multiSelect && selectedIds.size > 0 && (
                <span className="badge badge-primary text-xs">
                  已选 {selectedIds.size}
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-surface-100 dark:hover:bg-surface-700 rounded-lg transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
          
          {/* Search & Select All */}
          <div className="p-4 border-b border-surface-200 dark:border-surface-700 space-y-3">
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-surface-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`搜索${getTypeLabel()}...`}
                className="input pl-10"
              />
            </div>
            {multiSelect && filteredItems.length > 0 && (
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={handleSelectAll}
                    className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                  />
                  全选 ({filteredItems.length})
                </label>
              </div>
            )}
          </div>
          
          {/* Items list */}
          <div className="flex-1 overflow-y-auto p-4">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent"></div>
              </div>
            ) : filteredItems.length > 0 ? (
              <div className="space-y-2">
                {filteredItems.map((item) => {
                  const itemId = getItemId(item);
                  const isSelected = selectedIds.has(itemId);
                  
                  return (
                    <motion.button
                      key={itemId}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => toggleSelect(itemId)}
                      className={`w-full p-3 rounded-lg border transition-all text-left ${
                        isSelected
                          ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                          : 'border-surface-200 dark:border-surface-700 hover:border-primary-400 dark:hover:border-primary-500 hover:bg-primary-50 dark:hover:bg-primary-900/20'
                      }`}
                    >
                      {type === 'note' && (
                        <div className="flex items-center gap-3">
                          <div className={`w-6 h-6 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                            isSelected
                              ? 'bg-primary-500 border-primary-500 text-white'
                              : 'border-surface-300 dark:border-surface-600'
                          }`}>
                            {isSelected && <CheckIcon className="w-4 h-4" />}
                          </div>
                          <div className="w-10 h-10 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                            <MapIcon className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">
                              {(item as GeneratedNote).categoryName}
                            </p>
                            <p className="text-sm text-surface-500">
                              {(item as GeneratedNote).conversationCount} 个对话 · 
                              {new Date((item as GeneratedNote).createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                      )}
                      
                      {type === 'card' && (
                        <div className="flex items-start gap-3">
                          <div className={`w-6 h-6 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 ${
                            isSelected
                              ? 'bg-primary-500 border-primary-500 text-white'
                              : 'border-surface-300 dark:border-surface-600'
                          }`}>
                            {isSelected && <CheckIcon className="w-4 h-4" />}
                          </div>
                          <div className="w-10 h-10 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center flex-shrink-0">
                            <RectangleStackIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium line-clamp-1">
                              {(item as KnowledgeCard).front}
                            </p>
                            <p className="text-sm text-surface-500 line-clamp-2">
                              {(item as KnowledgeCard).back}
                            </p>
                          </div>
                        </div>
                      )}
                      
                      {type === 'category' && (
                        <div className="flex items-center gap-3">
                          <div className={`w-6 h-6 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                            isSelected
                              ? 'bg-primary-500 border-primary-500 text-white'
                              : 'border-surface-300 dark:border-surface-600'
                          }`}>
                            {isSelected && <CheckIcon className="w-4 h-4" />}
                          </div>
                          <div 
                            className="w-10 h-10 rounded-lg flex items-center justify-center"
                            style={{ 
                              backgroundColor: (item as CategoryOption).isUncategorized 
                                ? '#F3F4F6' 
                                : `${(item as CategoryOption).color}20` 
                            }}
                          >
                            {(item as CategoryOption).isUncategorized ? (
                              <InboxIcon className="w-5 h-5 text-surface-500" />
                            ) : (
                              <FolderIcon 
                                className="w-5 h-5" 
                                style={{ color: (item as CategoryOption).color }}
                              />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">
                              {(item as CategoryOption).name}
                            </p>
                            <p className="text-sm text-surface-500">
                              {(item as CategoryOption)._count?.conversations || 0} 个对话 · 
                              {(item as CategoryOption)._count?.cards || 0} 个卡片
                            </p>
                          </div>
                        </div>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-8 text-surface-500">
                {search
                  ? '没有找到匹配的内容'
                  : `暂无${getTypeLabel()}`}
              </div>
            )}
          </div>
          
          {/* Footer with confirm button */}
          {multiSelect && (
            <div className="p-4 border-t border-surface-200 dark:border-surface-700 flex justify-end gap-3">
              <button onClick={onClose} className="btn-secondary">
                取消
              </button>
              <button
                onClick={handleConfirm}
                disabled={selectedIds.size === 0}
                className="btn-primary"
              >
                确认添加 ({selectedIds.size})
              </button>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
