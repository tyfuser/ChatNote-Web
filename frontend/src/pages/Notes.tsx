import { useEffect, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  MagnifyingGlassIcon,
  FunnelIcon,
  PlusIcon,
  ArrowPathIcon,
  FolderIcon,
  PencilIcon,
  EyeIcon,
  InboxIcon,
  AdjustmentsHorizontalIcon,
  ListBulletIcon,
  DocumentTextIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { conversationApi, categoryApi } from '../services/api';
import type { Conversation, Category } from '../types';
import CategoryModal from '../components/notes/CategoryModal';
import CategoryDetailModal from '../components/notes/CategoryDetailModal';
import ConversationEditor from '../components/notes/ConversationEditor';
import DocumentUploadModal from '../components/notes/DocumentUploadModal';
import DocumentTaskList, { useActiveTaskCount } from '../components/notes/DocumentTaskList';

const platforms = [
  { id: 'all', name: '全部平台' },
  { id: 'doubao', name: '豆包' },
  { id: 'chatgpt', name: 'ChatGPT' },
  { id: 'gemini', name: 'Gemini' },
  { id: 'claude', name: 'Claude' },
  { id: 'document', name: '文档解析' },
  { id: 'other', name: '其他' },
];

export default function Notes() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('categoryId') || '');
  const [selectedPlatform, setSelectedPlatform] = useState(searchParams.get('platform') || 'all');
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [showCategoryDetailModal, setShowCategoryDetailModal] = useState(false);
  const [viewingCategory, setViewingCategory] = useState<Category | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isEditMode, setIsEditMode] = useState(false);
  const [showDocumentModal, setShowDocumentModal] = useState(false);
  const [showTaskList, setShowTaskList] = useState(false);
  const activeTaskCount = useActiveTaskCount();
  
  const fetchData = async () => {
    setIsLoading(true);
    try {
      const params: Record<string, string | number | boolean> = { page, limit: 20 };
      if (search) params.search = search;
      if (selectedCategory && selectedCategory !== 'uncategorized') params.categoryId = selectedCategory;
      if (selectedCategory === 'uncategorized') params.uncategorized = true;
      if (selectedPlatform && selectedPlatform !== 'all') params.platform = selectedPlatform;
      // Include messages in edit mode for the ConversationEditor
      if (isEditMode) params.includeMessages = true;
      
      const [conversationsRes, categoriesRes] = await Promise.all([
        conversationApi.getAll(params),
        categoryApi.getAll(),
      ]);
      
      setConversations(conversationsRes.data.data);
      setTotalPages(conversationsRes.data.meta?.totalPages || 1);
      setCategories(categoriesRes.data.data);
    } catch (error) {
      toast.error('加载失败');
    } finally {
      setIsLoading(false);
    }
  };
  
  useEffect(() => {
    fetchData();
  }, [page, selectedCategory, selectedPlatform, isEditMode]);
  
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchData();
  };
  
  const handleCategoryChange = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setPage(1);
    if (categoryId) {
      setSearchParams({ categoryId });
    } else {
      setSearchParams({});
    }
  };
  
  const handleSync = async () => {
    toast.loading('同步功能需要在浏览器插件中触发', { duration: 3000 });
  };

  const handleQuickAssignCategory = async (conversationId: string, categoryId: string | null) => {
    try {
      await conversationApi.update(conversationId, { categoryId });
      toast.success(categoryId ? '已分配到分区' : '已移除分区');
      fetchData();
    } catch (error) {
      toast.error('操作失败');
    }
  };
  
  const platformColors: Record<string, string> = {
    doubao: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    chatgpt: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    gemini: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
    claude: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
    document: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300',
    other: 'bg-surface-100 text-surface-700 dark:bg-surface-700 dark:text-surface-300',
  };
  
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold">对话管理</h1>
          <p className="text-surface-500">管理和编辑 AI 对话，为生成高质量思维导图做准备</p>
        </div>
        
        <div className="flex items-center gap-3">
          <button onClick={handleSync} className="btn-secondary">
            <ArrowPathIcon className="w-5 h-5 mr-2" />
            同步
          </button>
          <button 
            onClick={() => setShowDocumentModal(true)}
            className="btn-secondary"
          >
            <DocumentTextIcon className="w-5 h-5 mr-2" />
            文档解析
          </button>
          <button 
            onClick={() => setShowTaskList(true)}
            className="btn-secondary relative"
          >
            <ClockIcon className="w-5 h-5 mr-2" />
            任务队列
            {activeTaskCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-primary-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
                {activeTaskCount}
              </span>
            )}
          </button>
          <button 
            onClick={() => setIsEditMode(!isEditMode)} 
            className={`btn-secondary ${isEditMode ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 border-primary-300' : ''}`}
          >
            {isEditMode ? (
              <>
                <ListBulletIcon className="w-5 h-5 mr-2" />
                浏览模式
              </>
            ) : (
              <>
                <AdjustmentsHorizontalIcon className="w-5 h-5 mr-2" />
                编辑模式
              </>
            )}
          </button>
          <button onClick={() => {
            setEditingCategory(null);
            setShowCategoryModal(true);
          }} className="btn-primary">
            <PlusIcon className="w-5 h-5 mr-2" />
            新建分区
          </button>
        </div>
      </div>
      
      {/* Filters */}
      <div className="card p-4">
        <div className="flex flex-col lg:flex-row gap-4">
          {/* Search */}
          <form onSubmit={handleSearch} className="flex-1">
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-surface-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索笔记..."
                className="input pl-12"
              />
            </div>
          </form>
          
          {/* Category filter */}
          <div className="flex items-center gap-2">
            <FolderIcon className="w-5 h-5 text-surface-400" />
            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="input py-2"
            >
              <option value="">全部分区</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          
          {/* Platform filter */}
          <div className="flex items-center gap-2">
            <FunnelIcon className="w-5 h-5 text-surface-400" />
            <select
              value={selectedPlatform}
              onChange={(e) => {
                setSelectedPlatform(e.target.value);
                setPage(1);
              }}
              className="input py-2"
            >
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      
      {/* Categories bar */}
      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => handleCategoryChange('')}
            className={`badge ${!selectedCategory ? 'badge-primary' : 'badge-secondary'} cursor-pointer transition-colors`}
          >
            全部
          </button>
          <button
            onClick={() => handleCategoryChange('uncategorized')}
            className={`badge ${selectedCategory === 'uncategorized' ? 'badge-primary' : 'badge-secondary'} cursor-pointer transition-colors`}
          >
            <InboxIcon className="w-3 h-3 mr-1" />
            未分类
          </button>
          {categories.map((cat) => (
            <div key={cat.id} className="flex items-center group">
              <button
                onClick={() => handleCategoryChange(cat.id)}
                className={`badge cursor-pointer transition-colors rounded-r-none ${
                  selectedCategory === cat.id ? 'badge-primary' : 'badge-secondary'
                }`}
                style={selectedCategory === cat.id ? { backgroundColor: cat.color + '20', color: cat.color } : undefined}
              >
                <span
                  className="w-2 h-2 rounded-full mr-1.5"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.name}
                {cat._count?.conversations ? ` (${cat._count.conversations})` : ''}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setViewingCategory(cat);
                  setShowCategoryDetailModal(true);
                }}
                className={`px-1.5 py-0.5 text-xs transition-colors ${
                  selectedCategory === cat.id 
                    ? 'hover:bg-primary-100 dark:hover:bg-primary-900' 
                    : 'bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600'
                }`}
                style={selectedCategory === cat.id ? { backgroundColor: cat.color + '25', color: cat.color } : undefined}
                title="查看详情"
              >
                <EyeIcon className="w-3 h-3" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingCategory(cat);
                  setShowCategoryModal(true);
                }}
                className={`px-1.5 py-0.5 rounded-r-full text-xs transition-colors ${
                  selectedCategory === cat.id 
                    ? 'hover:bg-primary-100 dark:hover:bg-primary-900' 
                    : 'bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600'
                }`}
                style={selectedCategory === cat.id ? { backgroundColor: cat.color + '30', color: cat.color } : undefined}
                title="编辑分区"
              >
                <PencilIcon className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      
      {/* Edit mode hint */}
      {isEditMode && (
        <div className="card p-4 bg-primary-50 dark:bg-primary-900/20 border-primary-200 dark:border-primary-800">
          <p className="text-sm text-primary-700 dark:text-primary-300">
            <AdjustmentsHorizontalIcon className="w-4 h-4 inline mr-2" />
            <strong>编辑模式：</strong>选择对话进行编辑，标记有意义/无意义的对话，添加注释，或编辑/删除单条消息。只有标记为"有意义"的对话会被用于生成思维导图。
          </p>
        </div>
      )}

      {/* Notes list */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent"></div>
        </div>
      ) : isEditMode ? (
        /* Edit mode - use ConversationEditor */
        <ConversationEditor
          conversations={conversations}
          onUpdate={fetchData}
        />
      ) : conversations.length > 0 ? (
        /* Browse mode - card list */
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid gap-4"
        >
          {conversations.map((conv) => (
            <motion.div
              key={conv.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="card-hover p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <Link to={`/notes/${conv.id}`} className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <span className={`badge ${platformColors[conv.platform] || platformColors.other}`}>
                      {platforms.find(p => p.id === conv.platform)?.name || conv.platform}
                    </span>
                    {conv.category && (
                      <span
                        className="badge"
                        style={{ backgroundColor: conv.category.color + '20', color: conv.category.color }}
                      >
                        {conv.category.name}
                      </span>
                    )}
                    {!conv.category && (
                      <span className="badge badge-secondary text-surface-400">
                        <InboxIcon className="w-3 h-3 mr-1" />
                        未分类
                      </span>
                    )}
                    {conv.isMeaningful === false && (
                      <span className="badge bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">
                        已排除
                      </span>
                    )}
                  </div>
                  <h3 className="font-semibold text-lg mb-1 truncate">{conv.title}</h3>
                  {conv.annotation && (
                    <p className="text-primary-600 dark:text-primary-400 text-sm italic mb-1">💬 {conv.annotation}</p>
                  )}
                  {conv.note && (
                    <p className="text-surface-500 text-sm line-clamp-2">{conv.note}</p>
                  )}
                </Link>
                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                  <div className="text-right text-sm text-surface-500">
                    <p>{conv._count?.messages || 0} 条消息</p>
                    <p className="mt-1">{new Date(conv.updatedAt).toLocaleDateString()}</p>
                  </div>
                  {/* Quick category assignment */}
                  <div className="relative">
                    <select
                      value={conv.categoryId || ''}
                      onChange={(e) => {
                        e.stopPropagation();
                        handleQuickAssignCategory(conv.id, e.target.value || null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs py-1 px-2 rounded-lg border border-surface-200 dark:border-surface-600 bg-white dark:bg-surface-800 hover:border-primary-400 dark:hover:border-primary-500 transition-colors cursor-pointer"
                    >
                      <option value="">移至分区...</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <div className="card p-12 text-center">
          <FolderIcon className="w-16 h-16 mx-auto mb-4 text-surface-300" />
          <h3 className="text-lg font-semibold mb-2">暂无笔记</h3>
          <p className="text-surface-500 mb-4">
            使用浏览器插件采集 AI 对话后，同步到这里进行管理
          </p>
          <button onClick={handleSync} className="btn-primary">
            <ArrowPathIcon className="w-5 h-5 mr-2" />
            同步数据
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
      
      {/* Category Modal */}
      <CategoryModal
        isOpen={showCategoryModal}
        onClose={() => {
          setShowCategoryModal(false);
          setEditingCategory(null);
        }}
        onSuccess={() => {
          setShowCategoryModal(false);
          setEditingCategory(null);
          fetchData();
        }}
        category={editingCategory}
      />

      {/* Category Detail Modal */}
      <CategoryDetailModal
        isOpen={showCategoryDetailModal}
        onClose={() => {
          setShowCategoryDetailModal(false);
          setViewingCategory(null);
        }}
        category={viewingCategory}
      />

      {/* Document Upload Modal */}
      <DocumentUploadModal
        isOpen={showDocumentModal}
        onClose={() => setShowDocumentModal(false)}
        onSuccess={(conversationId) => {
          setShowDocumentModal(false);
          fetchData();
          if (conversationId) {
            navigate(`/notes/${conversationId}`);
          }
        }}
      />

      {/* Document Task List */}
      <DocumentTaskList
        isOpen={showTaskList}
        onClose={() => setShowTaskList(false)}
      />
    </div>
  );
}
