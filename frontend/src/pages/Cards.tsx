import { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  PlusIcon,
  MagnifyingGlassIcon,
  ClockIcon,
  ArrowPathIcon,
  SparklesIcon,
  FolderPlusIcon,
  PencilIcon,
  TrashIcon,
  PauseCircleIcon,
  StarIcon,
  PlayIcon,
  FolderIcon,
  ArrowLeftIcon,
} from '@heroicons/react/24/outline';
import { FolderIcon as FolderIconSolid } from '@heroicons/react/24/solid';
import toast from 'react-hot-toast';
import { cardApi, categoryApi, folderApi } from '../services/api';
import type { KnowledgeCard, CardReviewStats, Category, CardFolder } from '../types';
import CardModal from '../components/cards/CardModal';
import FolderModal from '../components/cards/FolderModal';

type GridItem = 
  | { type: 'folder'; data: CardFolder }
  | { type: 'card'; data: KnowledgeCard };

// Sortable Card component
function SortableCard({ 
  card, 
  onClick,
  isOverlay = false,
}: { 
  card: KnowledgeCard; 
  onClick: () => void;
  isOverlay?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ 
    id: `card-${card.id}`,
    data: { type: 'card', item: card },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  if (isOverlay) {
    return (
      <div className="card-hover p-5 flex flex-col shadow-2xl rotate-3 opacity-95">
        <div className="flex-1">
          <h3 className="font-medium mb-2 line-clamp-2">{card.front}</h3>
          <p className="text-sm text-surface-500 line-clamp-1">{card.back}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`card-hover p-5 flex flex-col cursor-grab active:cursor-grabbing touch-none ${
        isDragging ? 'opacity-0' : ''
      }`}
      onClick={() => {
        if (!isDragging) onClick();
      }}
    >
      <div className="flex-1">
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          {card.category && (
            <span
              className="badge text-xs"
              style={{ backgroundColor: card.category.color + '20', color: card.category.color }}
            >
              {card.category.name}
            </span>
          )}
          {card.folder && (
            <span
              className="badge text-xs flex items-center gap-1"
              style={{ backgroundColor: (card.folder.color || '#6B7280') + '20', color: card.folder.color || '#6B7280' }}
            >
              <FolderIcon className="w-3 h-3" />
              {card.folder.name}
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
    </div>
  );
}

// Sortable Folder component
function SortableFolderCard({ 
  folder, 
  onClick, 
  onContextMenu,
  isOverlay = false,
}: { 
  folder: CardFolder;
  onClick: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  isOverlay?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ 
    id: `folder-${folder.id}`,
    data: { type: 'folder', item: folder },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const stats = folder.stats;

  if (isOverlay) {
    return (
      <div className="bg-white rounded-xl border-2 border-blue-400 p-4 shadow-2xl rotate-3 opacity-95">
        <div className="flex items-center gap-2">
          <FolderIconSolid className="w-6 h-6" style={{ color: folder.color || '#3B82F6' }} />
          <h3 className="font-medium text-gray-900">{folder.name}</h3>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => {
        if (!isDragging) onClick();
      }}
      onContextMenu={onContextMenu}
      className={`
        group relative p-4 bg-gradient-to-br from-gray-50 to-white rounded-xl border-2 
        cursor-grab active:cursor-grabbing touch-none
        transition-all duration-200 hover:shadow-md
        ${isDragging ? 'opacity-0' : ''}
        ${isOver ? 'border-blue-500 bg-blue-50 scale-105 ring-2 ring-blue-300' : 'border-gray-200 hover:border-gray-300'}
      `}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <FolderIconSolid 
            className="w-8 h-8" 
            style={{ color: folder.color || '#3B82F6' }} 
          />
          <div>
            <h3 className="font-medium text-gray-900 truncate max-w-[120px]">
              {folder.name}
            </h3>
            {/* Status badge */}
            {folder.reviewStatus === 'paused' && (
              <span className="text-xs text-gray-500 flex items-center gap-1">
                <PauseCircleIcon className="w-3 h-3" />
                已暂停
              </span>
            )}
            {folder.reviewStatus === 'focused' && (
              <span className="text-xs text-yellow-600 flex items-center gap-1">
                <StarIcon className="w-3 h-3" />
                重点关注
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="flex flex-col">
            <span className="text-gray-500 text-xs">总卡片</span>
            <span className="font-semibold text-gray-900">{stats.total}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-gray-500 text-xs">待复习</span>
            <span className={`font-semibold ${stats.dueNow > 0 ? 'text-orange-600' : 'text-gray-900'}`}>
              {stats.dueNow}
            </span>
          </div>
        </div>
      )}

      {/* Drop indicator */}
      {isOver && (
        <div className="absolute inset-0 rounded-xl bg-blue-100/50 flex items-center justify-center pointer-events-none">
          <span className="text-blue-600 font-medium text-sm">放入文件夹</span>
        </div>
      )}
    </div>
  );
}

// Remove from folder drop zone
function RemoveFromFolderDropZone() {
  const { isOver, setNodeRef } = useDroppable({
    id: 'remove-from-folder',
    data: { type: 'remove-from-folder' },
  });

  return (
    <div
      ref={setNodeRef}
      className={`
        p-4 rounded-xl border-2 border-dashed transition-all
        flex items-center justify-center gap-2
        ${isOver 
          ? 'border-red-400 bg-red-50 text-red-600 scale-105' 
          : 'border-gray-300 text-gray-500 hover:border-gray-400'
        }
      `}
    >
      <ArrowLeftIcon className="w-5 h-5" />
      <span className="font-medium">拖到这里移出文件夹</span>
    </div>
  );
}

// Context menu for folder
interface ContextMenuProps {
  x: number;
  y: number;
  folder: CardFolder;
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange: (status: 'normal' | 'paused' | 'focused') => void;
  onClose: () => void;
}

function FolderContextMenu({ x, y, folder, onEdit, onDelete, onStatusChange, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  const adjustedX = Math.min(x, window.innerWidth - 200);
  const adjustedY = Math.min(y, window.innerHeight - 250);

  return (
    <div
      ref={menuRef}
      className="fixed z-50 bg-white rounded-lg shadow-xl border border-gray-200 py-1 min-w-[180px]"
      style={{ left: adjustedX, top: adjustedY }}
    >
      <button
        onClick={onEdit}
        className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
      >
        <PencilIcon className="w-4 h-4" />
        编辑文件夹
      </button>
      
      <div className="border-t border-gray-100 my-1" />
      
      {folder.reviewStatus !== 'normal' && (
        <button
          onClick={() => onStatusChange('normal')}
          className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
        >
          <PlayIcon className="w-4 h-4" />
          恢复正常复习
        </button>
      )}
      
      {folder.reviewStatus !== 'paused' && (
        <button
          onClick={() => onStatusChange('paused')}
          className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2 text-gray-600"
        >
          <PauseCircleIcon className="w-4 h-4" />
          暂停复习
        </button>
      )}
      
      {folder.reviewStatus !== 'focused' && (
        <button
          onClick={() => onStatusChange('focused')}
          className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2 text-yellow-600"
        >
          <StarIcon className="w-4 h-4" />
          标记为重点
        </button>
      )}
      
      <div className="border-t border-gray-100 my-1" />
      
      <button
        onClick={onDelete}
        className="w-full px-4 py-2 text-left text-sm hover:bg-red-50 flex items-center gap-2 text-red-600"
      >
        <TrashIcon className="w-4 h-4" />
        删除文件夹
      </button>
    </div>
  );
}

export default function Cards() {
  const [cards, setCards] = useState<KnowledgeCard[]>([]);
  const [folders, setFolders] = useState<CardFolder[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [stats, setStats] = useState<CardReviewStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState(''); // '', 'unfiled', or folder id
  const [currentFolder, setCurrentFolder] = useState<CardFolder | null>(null); // null = root view
  
  // Modal states
  const [showCardModal, setShowCardModal] = useState(false);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [editingCard, setEditingCard] = useState<KnowledgeCard | null>(null);
  const [editingFolder, setEditingFolder] = useState<CardFolder | null>(null);
  
  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  
  // Context menu
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; folder: CardFolder } | null>(null);
  
  // Drag state
  const [activeItem, setActiveItem] = useState<GridItem | null>(null);

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // Fetch folders
  const fetchFolders = useCallback(async () => {
    try {
      const params = selectedCategory ? { categoryId: selectedCategory } : undefined;
      const foldersRes = await folderApi.getAll(params);
      setFolders(foldersRes.data.data);
    } catch (error) {
      console.error('Failed to fetch folders:', error);
    }
  }, [selectedCategory]);

  // Fetch cards
  const fetchCards = useCallback(async () => {
    setIsLoading(true);
    try {
      const params: Record<string, string | number | boolean> = { page, limit: 20 };
      if (search) params.search = search;
      if (selectedCategory) params.categoryId = selectedCategory;
      if (currentFolder) {
        params.folderId = currentFolder.id;
      } else if (selectedFolderId === 'unfiled') {
        params.unfiled = true;
      }
      
      const cardsRes = await cardApi.getAll(params);
      setCards(cardsRes.data.data);
      setTotalPages(cardsRes.data.meta?.totalPages || 1);
    } catch (error) {
      toast.error('加载卡片失败');
    } finally {
      setIsLoading(false);
    }
  }, [page, search, selectedCategory, currentFolder, selectedFolderId]);

  // Fetch all data
  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [statsRes, categoriesRes] = await Promise.all([
        cardApi.getStats(),
        categoryApi.getAll(),
      ]);
      setStats(statsRes.data.data);
      setCategories(categoriesRes.data.data);
      
      await Promise.all([fetchFolders(), fetchCards()]);
    } catch (error) {
      toast.error('加载失败');
    } finally {
      setIsLoading(false);
    }
  }, [fetchFolders, fetchCards]);
  
  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    fetchFolders();
    setCurrentFolder(null);
    setPage(1);
  }, [selectedCategory]);

  useEffect(() => {
    fetchCards();
  }, [page, currentFolder, selectedFolderId]);
  
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchCards();
  };
  
  const handleDeleteCard = async (id: string) => {
    if (!confirm('确定要删除这张卡片吗？')) return;
    
    try {
      await cardApi.delete(id);
      toast.success('删除成功');
      fetchCards();
      fetchFolders();
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const handleDeleteFolder = async (folder: CardFolder) => {
    if (!confirm(`确定要删除文件夹"${folder.name}"吗？文件夹内的卡片将保留。`)) return;
    
    try {
      await folderApi.delete(folder.id);
      toast.success('文件夹已删除');
      if (currentFolder?.id === folder.id) {
        setCurrentFolder(null);
      }
      fetchFolders();
      setContextMenu(null);
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const handleFolderStatusChange = async (folder: CardFolder, status: 'normal' | 'paused' | 'focused') => {
    try {
      await folderApi.update(folder.id, { reviewStatus: status });
      toast.success('状态已更新');
      fetchFolders();
      setContextMenu(null);
    } catch (error) {
      toast.error('更新失败');
    }
  };
  
  const openEditCardModal = (card: KnowledgeCard) => {
    setEditingCard(card);
    setShowCardModal(true);
  };
  
  const openCreateCardModal = () => {
    setEditingCard(null);
    setShowCardModal(true);
  };

  const openEditFolderModal = (folder: CardFolder) => {
    setEditingFolder(folder);
    setShowFolderModal(true);
    setContextMenu(null);
  };

  const openCreateFolderModal = () => {
    setEditingFolder(null);
    setShowFolderModal(true);
  };

  // Build grid items
  const gridItems: GridItem[] = [];
  const isSearching = search.trim().length > 0;
  const isFilteringByFolder = selectedFolderId !== '';
  
  // Determine what to show:
  // - Searching: show all matching cards, no folders
  // - Filtering by folder (including unfiled): show only cards, no folders
  // - Default view: show folders first, then unfiled cards
  if (!currentFolder && !isSearching && !isFilteringByFolder) {
    // Default view: show folders and unfiled cards
    folders.forEach(f => gridItems.push({ type: 'folder', data: f }));
    cards.filter(c => !c.folderId).forEach(c => gridItems.push({ type: 'card', data: c }));
  } else {
    // Searching, filtering, or inside folder: show only cards
    cards.forEach(c => gridItems.push({ type: 'card', data: c }));
  }

  const sortableIds = gridItems.map(item => 
    item.type === 'folder' ? `folder-${item.data.id}` : `card-${(item.data as KnowledgeCard).id}`
  );

  // DnD handlers
  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const activeData = active.data.current;
    
    if (activeData?.type === 'card') {
      setActiveItem({ type: 'card', data: activeData.item });
    } else if (activeData?.type === 'folder') {
      setActiveItem({ type: 'folder', data: activeData.item });
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveItem(null);

    if (!over || active.id === over.id) return;

    const activeData = active.data.current;
    const overData = over.data.current;

    // Card dropped on "remove from folder" zone
    if (activeData?.type === 'card' && overData?.type === 'remove-from-folder') {
      const card = activeData.item as KnowledgeCard;
      
      if (!card.folderId) return; // Already not in a folder

      try {
        await folderApi.moveCards('none', [card.id]);
        toast.success('已移出文件夹');
        fetchCards();
        fetchFolders();
      } catch (error) {
        toast.error('移出失败');
      }
      return;
    }

    // Card dropped on folder - move card to folder
    if (activeData?.type === 'card' && overData?.type === 'folder') {
      const card = activeData.item as KnowledgeCard;
      const targetFolder = overData.item as CardFolder;
      
      if (card.folderId === targetFolder.id) return;

      try {
        await folderApi.moveCards(targetFolder.id, [card.id]);
        toast.success(`已移动到 "${targetFolder.name}"`);
        fetchCards();
        fetchFolders();
      } catch (error) {
        toast.error('移动失败');
      }
      return;
    }

    // Folder reorder
    if (activeData?.type === 'folder' && overData?.type === 'folder') {
      const activeFolder = activeData.item as CardFolder;
      const overFolder = overData.item as CardFolder;
      
      const oldIndex = folders.findIndex(f => f.id === activeFolder.id);
      const newIndex = folders.findIndex(f => f.id === overFolder.id);
      
      if (oldIndex === newIndex) return;

      // Optimistic update
      const newFolders = [...folders];
      const [removed] = newFolders.splice(oldIndex, 1);
      newFolders.splice(newIndex, 0, removed);
      setFolders(newFolders);

      try {
        await folderApi.reorder(newFolders.map(f => f.id));
      } catch (error) {
        toast.error('排序失败');
        fetchFolders();
      }
      return;
    }

    // Card reorder (future: could save card order)
  };
  
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-display font-bold">知识卡片</h1>
            <p className="text-surface-500">使用间隔重复法复习你的知识</p>
          </div>
          
          <div className="flex gap-2">
            {!currentFolder && (
              <button onClick={openCreateFolderModal} className="btn-secondary">
                <FolderPlusIcon className="w-5 h-5 mr-2" />
                新建文件夹
              </button>
            )}
            <button onClick={openCreateCardModal} className="btn-primary">
              <PlusIcon className="w-5 h-5 mr-2" />
              创建卡片
            </button>
          </div>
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
                setCurrentFolder(null);
                setSelectedFolderId('');
                setPage(1);
              }}
              className="input py-2 w-full sm:w-40"
            >
              <option value="">全部分区</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={selectedFolderId}
              onChange={(e) => {
                const value = e.target.value;
                setSelectedFolderId(value);
                if (value && value !== 'unfiled') {
                  const folder = folders.find(f => f.id === value);
                  setCurrentFolder(folder || null);
                } else {
                  setCurrentFolder(null);
                }
                setPage(1);
              }}
              className="input py-2 w-full sm:w-40"
            >
              <option value="">全部文件夹</option>
              <option value="unfiled">未分组</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Current folder breadcrumb */}
        {currentFolder && (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setCurrentFolder(null);
                  setPage(1);
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors text-gray-700"
              >
                <ArrowLeftIcon className="w-4 h-4" />
                返回
              </button>
              <div className="flex items-center gap-2">
                <FolderIconSolid 
                  className="w-5 h-5" 
                  style={{ color: currentFolder.color || '#3B82F6' }} 
                />
                <span className="font-medium">{currentFolder.name}</span>
                {currentFolder.stats && (
                  <span className="text-sm text-gray-500">
                    ({currentFolder.stats.total} 张卡片)
                  </span>
                )}
              </div>
            </div>
            {/* Remove from folder drop zone */}
            <RemoveFromFolderDropZone />
          </div>
        )}
        
        {/* Grid */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent"></div>
          </div>
        ) : gridItems.length > 0 ? (
          <SortableContext items={sortableIds} strategy={rectSortingStrategy}>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="grid md:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {gridItems.map((item) => (
                item.type === 'folder' ? (
                  <SortableFolderCard
                    key={`folder-${item.data.id}`}
                    folder={item.data}
                    onClick={() => {
                      setCurrentFolder(item.data);
                      setPage(1);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        folder: item.data,
                      });
                    }}
                  />
                ) : (
                  <SortableCard
                    key={`card-${(item.data as KnowledgeCard).id}`}
                    card={item.data as KnowledgeCard}
                    onClick={() => openEditCardModal(item.data as KnowledgeCard)}
                  />
                )
              ))}
            </motion.div>
          </SortableContext>
        ) : (
          <div className="card p-12 text-center">
            <SparklesIcon className="w-16 h-16 mx-auto mb-4 text-surface-300" />
            <h3 className="text-lg font-semibold mb-2">
              {currentFolder ? '此文件夹为空' : '暂无内容'}
            </h3>
            <p className="text-surface-500 mb-4">
              {currentFolder 
                ? '拖拽卡片到这里或创建新卡片' 
                : '创建文件夹来组织卡片，或直接创建卡片'
              }
            </p>
            <div className="flex justify-center gap-3">
              {!currentFolder && (
                <button onClick={openCreateFolderModal} className="btn-secondary">
                  <FolderPlusIcon className="w-5 h-5 mr-2" />
                  创建文件夹
                </button>
              )}
              <button onClick={openCreateCardModal} className="btn-primary">
                <PlusIcon className="w-5 h-5 mr-2" />
                创建卡片
              </button>
            </div>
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
        
        {/* Context Menu */}
        {contextMenu && (
          <FolderContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            folder={contextMenu.folder}
            onEdit={() => openEditFolderModal(contextMenu.folder)}
            onDelete={() => handleDeleteFolder(contextMenu.folder)}
            onStatusChange={(status) => handleFolderStatusChange(contextMenu.folder, status)}
            onClose={() => setContextMenu(null)}
          />
        )}
        
        {/* Card Modal */}
        <CardModal
          isOpen={showCardModal}
          onClose={() => {
            setShowCardModal(false);
            setEditingCard(null);
          }}
          onSuccess={() => {
            setShowCardModal(false);
            setEditingCard(null);
            fetchCards();
            fetchFolders();
          }}
          card={editingCard}
          categories={categories}
          onDelete={handleDeleteCard}
        />

        {/* Folder Modal */}
        <FolderModal
          isOpen={showFolderModal}
          onClose={() => {
            setShowFolderModal(false);
            setEditingFolder(null);
          }}
          onSuccess={() => {
            setShowFolderModal(false);
            setEditingFolder(null);
            fetchFolders();
          }}
          folder={editingFolder}
          categories={categories}
          selectedCategoryId={selectedCategory}
        />
      </div>

      {/* Drag overlay */}
      <DragOverlay>
        {activeItem && activeItem.type === 'card' && (
          <div className="w-[300px]">
            <SortableCard
              card={activeItem.data as KnowledgeCard}
              onClick={() => {}}
              isOverlay
            />
          </div>
        )}
        {activeItem && activeItem.type === 'folder' && (
          <div className="w-[300px]">
            <SortableFolderCard
              folder={activeItem.data as CardFolder}
              onClick={() => {}}
              onContextMenu={() => {}}
              isOverlay
            />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
