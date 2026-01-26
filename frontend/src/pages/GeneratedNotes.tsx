import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DocumentTextIcon,
  TrashIcon,
  ArrowDownTrayIcon,
  SparklesIcon,
  FolderIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { generatedNoteApi, categoryApi } from '../services/api';
import type { GeneratedNote, Category } from '../types';
import GenerateNoteModal from '../components/notes/GenerateNoteModal';
import MindmapView from '../components/notes/MindmapView';

export default function GeneratedNotes() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [notes, setNotes] = useState<GeneratedNote[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('categoryId') || '');
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
  const [viewingNote, setViewingNote] = useState<GeneratedNote | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (selectedCategory) params.categoryId = selectedCategory;

      const [notesRes, categoriesRes] = await Promise.all([
        generatedNoteApi.getAll(params),
        categoryApi.getAll(),
      ]);

      setNotes(notesRes.data.data || []);
      setTotalPages(notesRes.data.meta?.totalPages || 1);
      setCategories(categoriesRes.data.data || []);
    } catch (error) {
      toast.error('加载失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, selectedCategory]);

  const handleCategoryChange = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setPage(1);
    if (categoryId) {
      setSearchParams({ categoryId });
    } else {
      setSearchParams({});
    }
  };

  const toggleNote = (id: string) => {
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSaveNote = async (note: GeneratedNote, newMarkdown: string) => {
    try {
      await generatedNoteApi.update(note.id, { markdown: newMarkdown });
      toast.success('保存成功');
      // Update viewing note if it's the same
      if (viewingNote?.id === note.id) {
        setViewingNote({ ...viewingNote, markdown: newMarkdown });
      }
      fetchData();
    } catch (error) {
      toast.error('保存失败');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这份笔记吗？')) return;

    try {
      await generatedNoteApi.delete(id);
      toast.success('删除成功');
      fetchData();
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const exportAsMarkdown = (note: GeneratedNote) => {
    const content = `# ${note.categoryName}

> 生成时间：${new Date(note.createdAt).toLocaleString('zh-CN')}
> 包含对话：${note.conversationCount} 个
> AI 模型：${note.model}

---

${note.markdown}
`;

    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.categoryName}_${new Date(note.createdAt).toLocaleDateString('zh-CN').replace(/\//g, '-')}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success('已导出 Markdown 文件');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold">思维导图笔记</h1>
          <p className="text-surface-500">AI 生成的结构化知识笔记</p>
        </div>

        <button
          onClick={() => setShowGenerateModal(true)}
          className="btn-primary"
        >
          <SparklesIcon className="w-5 h-5 mr-2" />
          生成新笔记
        </button>
      </div>

      {/* Category filter */}
      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <FolderIcon className="w-5 h-5 text-surface-400" />
          <span className="text-sm text-surface-500">按分区筛选：</span>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleCategoryChange('')}
              className={`badge ${!selectedCategory ? 'badge-primary' : 'badge-secondary'} cursor-pointer transition-colors`}
            >
              全部
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => handleCategoryChange(cat.id)}
                className={`badge cursor-pointer transition-colors ${
                  selectedCategory === cat.id ? 'badge-primary' : 'badge-secondary'
                }`}
                style={
                  selectedCategory === cat.id
                    ? { backgroundColor: cat.color + '20', color: cat.color }
                    : undefined
                }
              >
                <span
                  className="w-2 h-2 rounded-full mr-1.5"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Notes list */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent"></div>
        </div>
      ) : notes.length > 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="space-y-4"
        >
          {notes.map((note) => (
            <motion.div
              key={note.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="card overflow-hidden cursor-pointer hover:shadow-lg transition-shadow"
              onClick={() => setViewingNote(note)}
            >
              {/* Note Header */}
              <div className="p-4 bg-surface-50 dark:bg-surface-700/50 border-b border-surface-200 dark:border-surface-600">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 flex-1">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: note.category?.color || '#888' }}
                    />
                    <span className="font-semibold">{note.categoryName}</span>
                    <span className="text-sm text-surface-500">
                      {note.conversationCount} 篇对话 · {note.model}
                    </span>
                  </div>

                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <span className="text-xs text-surface-400">
                      {new Date(note.createdAt).toLocaleString('zh-CN')}
                    </span>
                    <button
                      onClick={() => exportAsMarkdown(note)}
                      className="p-2 rounded-lg hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
                      title="导出"
                    >
                      <ArrowDownTrayIcon className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(note.id)}
                      className="p-2 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 text-red-500 transition-colors"
                      title="删除"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Preview */}
              <div className="p-4 h-48 overflow-hidden relative">
                <div className="absolute inset-0 pointer-events-none">
                  <MindmapView 
                    markdown={note.markdown} 
                    title={note.categoryName}
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-white dark:to-surface-800" />
                <div className="absolute bottom-4 left-0 right-0 text-center">
                  <span className="text-sm text-primary-500 font-medium">
                    点击查看完整思维导图 →
                  </span>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <div className="card p-12 text-center">
          <DocumentTextIcon className="w-16 h-16 mx-auto mb-4 text-surface-300" />
          <h3 className="text-lg font-semibold mb-2">暂无笔记</h3>
          <p className="text-surface-500 mb-4">
            选择一个分区，让 AI 为你生成结构化的思维导图笔记
          </p>
          <button
            onClick={() => setShowGenerateModal(true)}
            className="btn-primary"
          >
            <SparklesIcon className="w-5 h-5 mr-2" />
            生成笔记
          </button>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="btn-secondary"
          >
            上一页
          </button>
          <span className="flex items-center px-4 text-surface-500">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="btn-secondary"
          >
            下一页
          </button>
        </div>
      )}

      {/* Generate Note Modal */}
      <GenerateNoteModal
        isOpen={showGenerateModal}
        onClose={() => setShowGenerateModal(false)}
        onSuccess={() => {
          setShowGenerateModal(false);
          fetchData();
        }}
        initialCategoryId={selectedCategory || undefined}
      />

      {/* Mindmap View Modal */}
      <AnimatePresence>
        {viewingNote && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-white dark:bg-surface-900"
          >
            {/* Header */}
            <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-6 py-4 bg-white/80 dark:bg-surface-900/80 backdrop-blur-lg border-b border-surface-200 dark:border-surface-700">
              <div className="flex items-center gap-4">
                <div
                  className="w-4 h-4 rounded-full"
                  style={{ backgroundColor: viewingNote.category?.color || '#888' }}
                />
                <div>
                  <h2 className="text-lg font-semibold">{viewingNote.categoryName}</h2>
                  <p className="text-sm text-surface-500">
                    {viewingNote.conversationCount} 篇对话 · {viewingNote.model} · {new Date(viewingNote.createdAt).toLocaleString('zh-CN')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => exportAsMarkdown(viewingNote)}
                  className="btn-secondary"
                >
                  <ArrowDownTrayIcon className="w-5 h-5 mr-2" />
                  导出
                </button>
                <button
                  onClick={() => setViewingNote(null)}
                  className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                >
                  <XMarkIcon className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Mindmap */}
            <div className="pt-20 h-full">
              <MindmapView
                markdown={viewingNote.markdown}
                title={viewingNote.categoryName}
                editable={true}
                onSave={(newMarkdown) => handleSaveNote(viewingNote, newMarkdown)}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
