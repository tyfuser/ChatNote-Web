import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  SparklesIcon,
  MapIcon,
  RectangleStackIcon,
  FolderIcon,
  InboxIcon,
  GlobeAltIcon,
  LockClosedIcon,
  ArrowPathIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { postApi, generatedNoteApi, cardApi, categoryApi } from '../../services/api';
import type { GeneratedNote, KnowledgeCard, Category } from '../../types';
import EmbedPicker from './EmbedPicker';

// Category option type matching EmbedPicker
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

interface PostEditorProps {
  initialData?: {
    id?: string;
    title: string;
    content: string;
    isPublic: boolean;
    allowFork: boolean;
    tags: string[];
    noteIds: string[];
    cardIds: string[];
    categoryIds: (string | null)[];  // null表示未分区
  };
  onSuccess: (postId: string) => void;
  onCancel: () => void;
}

export default function PostEditor({ initialData, onSuccess, onCancel }: PostEditorProps) {
  const [title, setTitle] = useState(initialData?.title || '');
  const [content, setContent] = useState(initialData?.content || '');
  const [isPublic, setIsPublic] = useState(initialData?.isPublic ?? true);
  const [allowFork, setAllowFork] = useState(initialData?.allowFork ?? true);
  const [tags, setTags] = useState<string[]>(initialData?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [selectedNotes, setSelectedNotes] = useState<GeneratedNote[]>([]);
  const [selectedCards, setSelectedCards] = useState<KnowledgeCard[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<CategoryOption[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuggestingTitle, setIsSuggestingTitle] = useState(false);
  const [showNotePicker, setShowNotePicker] = useState(false);
  const [showCardPicker, setShowCardPicker] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  
  const isEditing = !!initialData?.id;
  
  // Load initial embedded content
  useEffect(() => {
    if (initialData?.noteIds?.length) {
      loadNotes(initialData.noteIds);
    }
    if (initialData?.cardIds?.length) {
      loadCards(initialData.cardIds);
    }
    if (initialData?.categoryIds?.length) {
      loadCategories(initialData.categoryIds);
    }
  }, []);
  
  const loadNotes = async (ids: string[]) => {
    try {
      const notes = await Promise.all(
        ids.map(id => generatedNoteApi.getOne(id).then(r => r.data.data))
      );
      setSelectedNotes(notes.filter(Boolean));
    } catch (error) {
      console.error('Failed to load notes:', error);
    }
  };
  
  const loadCards = async (ids: string[]) => {
    try {
      // Use getAll with filter or individual fetches
      const res = await cardApi.getAll({ limit: 100 });
      const allCards = res.data.data as KnowledgeCard[];
      setSelectedCards(allCards.filter(c => ids.includes(c.id)));
    } catch (error) {
      console.error('Failed to load cards:', error);
    }
  };
  
  const loadCategories = async (ids: (string | null)[]) => {
    try {
      const categories: CategoryOption[] = [];
      
      // Check if uncategorized is included
      if (ids.includes(null) || ids.includes('uncategorized')) {
        categories.push({
          id: 'uncategorized',
          name: '未分区对话',
          color: '#9CA3AF',
          isUncategorized: true,
        });
      }
      
      // Load actual categories
      const categoryIds = ids.filter(id => id && id !== 'uncategorized') as string[];
      if (categoryIds.length > 0) {
        const res = await categoryApi.getAll();
        const allCategories = res.data.data as Category[];
        const selectedCats = allCategories.filter(c => categoryIds.includes(c.id));
        categories.push(...selectedCats.map(cat => ({
          id: cat.id,
          name: cat.name,
          color: cat.color,
          description: cat.description,
          _count: cat._count,
        })));
      }
      
      setSelectedCategories(categories);
    } catch (error) {
      console.error('Failed to load categories:', error);
    }
  };
  
  const handleSuggestTitle = async () => {
    if (!content.trim() && selectedNotes.length === 0 && selectedCards.length === 0 && selectedCategories.length === 0) {
      toast.error('请先输入内容或添加嵌入内容');
      return;
    }
    
    setIsSuggestingTitle(true);
    try {
      const categoryIds = selectedCategories.map(c => c.isUncategorized ? null : c.id);
      const res = await postApi.suggestTitle({
        content,
        noteIds: selectedNotes.map(n => n.id),
        cardIds: selectedCards.map(c => c.id),
        categoryIds,
      });
      
      const { titles } = res.data.data;
      if (titles?.length > 0) {
        // Show first suggestion, could add a picker later
        setTitle(titles[0]);
        toast.success('标题已生成');
      } else {
        toast.error('无法生成标题');
      }
    } catch (error) {
      toast.error('标题生成失败');
    } finally {
      setIsSuggestingTitle(false);
    }
  };
  
  const handleAddTag = () => {
    const tag = tagInput.trim();
    if (tag && !tags.includes(tag)) {
      setTags([...tags, tag]);
      setTagInput('');
    }
  };
  
  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter(t => t !== tag));
  };
  
  const handleAddNotes = (notes: GeneratedNote[]) => {
    const newNotes = notes.filter(note => !selectedNotes.find(n => n.id === note.id));
    if (newNotes.length > 0) {
      setSelectedNotes([...selectedNotes, ...newNotes]);
    }
    setShowNotePicker(false);
  };
  
  const handleRemoveNote = (noteId: string) => {
    setSelectedNotes(selectedNotes.filter(n => n.id !== noteId));
  };
  
  const handleAddCards = (cards: KnowledgeCard[]) => {
    const newCards = cards.filter(card => !selectedCards.find(c => c.id === card.id));
    if (newCards.length > 0) {
      setSelectedCards([...selectedCards, ...newCards]);
    }
    setShowCardPicker(false);
  };
  
  const handleRemoveCard = (cardId: string) => {
    setSelectedCards(selectedCards.filter(c => c.id !== cardId));
  };
  
  const handleAddCategories = (categories: CategoryOption[]) => {
    const newCategories = categories.filter(
      cat => !selectedCategories.find(c => c.id === cat.id)
    );
    if (newCategories.length > 0) {
      setSelectedCategories([...selectedCategories, ...newCategories]);
    }
    setShowCategoryPicker(false);
  };
  
  const handleRemoveCategory = (categoryId: string) => {
    setSelectedCategories(selectedCategories.filter(c => c.id !== categoryId));
  };
  
  const handleSubmit = async () => {
    if (!title.trim()) {
      toast.error('请输入标题');
      return;
    }
    
    if (!content.trim() && selectedNotes.length === 0 && selectedCards.length === 0 && selectedCategories.length === 0) {
      toast.error('请输入内容或添加嵌入内容');
      return;
    }
    
    setIsSubmitting(true);
    try {
      // Convert category IDs, using null for uncategorized
      const categoryIds = selectedCategories.map(c => 
        c.isUncategorized ? null : c.id
      );
      
      const data = {
        title: title.trim(),
        content: content.trim(),
        isPublic,
        allowFork,
        tags,
        noteIds: selectedNotes.map(n => n.id),
        cardIds: selectedCards.map(c => c.id),
        categoryIds,
      };
      
      let postId: string;
      if (isEditing && initialData?.id) {
        await postApi.update(initialData.id, data);
        postId = initialData.id;
        toast.success('帖子已更新');
      } else {
        const res = await postApi.create(data);
        postId = res.data.data.id;
        toast.success('帖子已发布');
      }
      
      onSuccess(postId);
    } catch (error) {
      toast.error(isEditing ? '更新失败' : '发布失败');
    } finally {
      setIsSubmitting(false);
    }
  };
  
  return (
    <div className="space-y-6">
      {/* Title */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-medium">标题</label>
          <button
            onClick={handleSuggestTitle}
            disabled={isSuggestingTitle}
            className="flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700 disabled:opacity-50"
          >
            {isSuggestingTitle ? (
              <ArrowPathIcon className="w-4 h-4 animate-spin" />
            ) : (
              <SparklesIcon className="w-4 h-4" />
            )}
            AI 生成标题
          </button>
        </div>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="输入帖子标题..."
          className="input"
          maxLength={100}
        />
      </div>
      
      {/* Content */}
      <div>
        <label className="block text-sm font-medium mb-2">内容</label>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="分享你的学习心得、笔记总结..."
          className="input resize-none"
          rows={8}
        />
        <p className="text-xs text-surface-500 mt-1">支持 Markdown 格式</p>
      </div>
      
      {/* Embedded Content */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setShowNotePicker(true)}
            className="btn-secondary text-sm"
          >
            <MapIcon className="w-4 h-4 mr-2" />
            嵌入思维导图
          </button>
          <button
            onClick={() => setShowCardPicker(true)}
            className="btn-secondary text-sm"
          >
            <RectangleStackIcon className="w-4 h-4 mr-2" />
            嵌入知识卡片
          </button>
          <button
            onClick={() => setShowCategoryPicker(true)}
            className="btn-secondary text-sm"
          >
            <FolderIcon className="w-4 h-4 mr-2" />
            嵌入分区
          </button>
        </div>
        
        {/* Selected Notes */}
        {selectedNotes.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">已嵌入的思维导图：</p>
            <div className="flex flex-wrap gap-2">
              {selectedNotes.map((note) => (
                <motion.div
                  key={note.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex items-center gap-2 px-3 py-1.5 bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300 rounded-lg text-sm"
                >
                  <MapIcon className="w-4 h-4" />
                  <span>{note.categoryName}</span>
                  <button
                    onClick={() => handleRemoveNote(note.id)}
                    className="p-0.5 hover:bg-primary-100 dark:hover:bg-primary-900/40 rounded"
                  >
                    <XMarkIcon className="w-3 h-3" />
                  </button>
                </motion.div>
              ))}
            </div>
          </div>
        )}
        
        {/* Selected Cards */}
        {selectedCards.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">已嵌入的知识卡片：</p>
            <div className="flex flex-wrap gap-2">
              {selectedCards.map((card) => (
                <motion.div
                  key={card.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 rounded-lg text-sm"
                >
                  <RectangleStackIcon className="w-4 h-4" />
                  <span className="max-w-[150px] truncate">{card.front}</span>
                  <button
                    onClick={() => handleRemoveCard(card.id)}
                    className="p-0.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 rounded"
                  >
                    <XMarkIcon className="w-3 h-3" />
                  </button>
                </motion.div>
              ))}
            </div>
          </div>
        )}
        
        {/* Selected Categories */}
        {selectedCategories.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">已嵌入的分区：</p>
            <div className="flex flex-wrap gap-2">
              {selectedCategories.map((cat) => (
                <motion.div
                  key={cat.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 rounded-lg text-sm"
                >
                  {cat.isUncategorized ? (
                    <InboxIcon className="w-4 h-4" />
                  ) : (
                    <FolderIcon className="w-4 h-4" style={{ color: cat.color }} />
                  )}
                  <span>{cat.name}</span>
                  <button
                    onClick={() => handleRemoveCategory(cat.id)}
                    className="p-0.5 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded"
                  >
                    <XMarkIcon className="w-3 h-3" />
                  </button>
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </div>
      
      {/* Tags */}
      <div>
        <label className="block text-sm font-medium mb-2">标签</label>
        <div className="flex items-center gap-2 mb-2">
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTag())}
            placeholder="添加标签..."
            className="input flex-1"
            maxLength={20}
          />
          <button
            onClick={handleAddTag}
            disabled={!tagInput.trim()}
            className="btn-secondary"
          >
            添加
          </button>
        </div>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span
                key={tag}
                className="badge badge-secondary flex items-center gap-1"
              >
                #{tag}
                <button
                  onClick={() => handleRemoveTag(tag)}
                  className="p-0.5 hover:bg-surface-200 dark:hover:bg-surface-600 rounded"
                >
                  <XMarkIcon className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
      
      {/* Settings */}
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
          />
          <GlobeAltIcon className="w-4 h-4 text-surface-500" />
          <span className="text-sm">公开帖子</span>
        </label>
        
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={allowFork}
            onChange={(e) => setAllowFork(e.target.checked)}
            className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
          />
          <LockClosedIcon className="w-4 h-4 text-surface-500" />
          <span className="text-sm">允许他人复制内容</span>
        </label>
      </div>
      
      {/* Actions */}
      <div className="flex justify-end gap-3 pt-4 border-t border-surface-200 dark:border-surface-700">
        <button onClick={onCancel} className="btn-secondary">
          取消
        </button>
        <button
          onClick={handleSubmit}
          disabled={isSubmitting}
          className="btn-primary"
        >
          {isSubmitting ? (
            <>
              <ArrowPathIcon className="w-4 h-4 mr-2 animate-spin" />
              {isEditing ? '更新中...' : '发布中...'}
            </>
          ) : (
            isEditing ? '更新帖子' : '发布帖子'
          )}
        </button>
      </div>
      
      {/* Embed Pickers */}
      {showNotePicker && (
        <EmbedPicker
          type="note"
          onSelect={handleAddNotes}
          onClose={() => setShowNotePicker(false)}
          excludeIds={selectedNotes.map(n => n.id)}
          multiSelect={true}
        />
      )}
      
      {showCardPicker && (
        <EmbedPicker
          type="card"
          onSelect={handleAddCards}
          onClose={() => setShowCardPicker(false)}
          excludeIds={selectedCards.map(c => c.id)}
          multiSelect={true}
        />
      )}
      
      {showCategoryPicker && (
        <EmbedPicker
          type="category"
          onSelect={handleAddCategories}
          onClose={() => setShowCategoryPicker(false)}
          excludeIds={selectedCategories.map(c => c.id)}
          multiSelect={true}
        />
      )}
    </div>
  );
}
