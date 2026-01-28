import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminStore } from '../stores/adminStore';
import { 
  adminApi, 
  AdminStats, 
  AdminUser, 
  ServerStatus, 
  InviteCode, 
  ApiKeyPoolItem, 
  ApiUsageStats, 
  BatchImportResult,
  DataCounts,
  AdminConversation,
  AdminMessage,
  AdminCard,
  AdminGeneratedNote,
  AdminPost,
  AdminDocumentTask,
} from '../services/api';

type TabType = 'overview' | 'users' | 'server' | 'inviteCodes' | 'apiKeys' | 'dataManagement';
type DataType = 'conversations' | 'messages' | 'cards' | 'generatedNotes' | 'posts' | 'documentTasks';

// Provider colors
const providerColors: Record<string, string> = {
  google: 'bg-blue-500/20 text-blue-400',
  openai: 'bg-green-500/20 text-green-400',
  anthropic: 'bg-orange-500/20 text-orange-400',
  deepseek: 'bg-purple-500/20 text-purple-400',
  openrouter: 'bg-pink-500/20 text-pink-400',
  qwen: 'bg-cyan-500/20 text-cyan-400',
  unknown: 'bg-gray-500/20 text-gray-400',
};

const providerNames: Record<string, string> = {
  google: 'Google (Gemini)',
  openai: 'OpenAI',
  anthropic: 'Anthropic (Claude)',
  deepseek: 'DeepSeek',
  openrouter: 'OpenRouter',
  qwen: '通义千问 (Qwen)',
  unknown: '未知',
};

// 所有支持的厂商列表（用于手动选择）
const allProviders = [
  { id: 'auto', name: '自动识别' },
  { id: 'google', name: 'Google (Gemini)' },
  { id: 'openai', name: 'OpenAI' },
  { id: 'anthropic', name: 'Anthropic (Claude)' },
  { id: 'deepseek', name: 'DeepSeek' },
  { id: 'openrouter', name: 'OpenRouter' },
  { id: 'qwen', name: '通义千问 (Qwen)' },
];

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { isAuthenticated, logout, initialize } = useAdminStore();
  
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [usersPage, setUsersPage] = useState(1);
  const [usersTotalPages, setUsersTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  
  // Invite codes state
  const [inviteCodes, setInviteCodes] = useState<InviteCode[]>([]);
  const [inviteCodesPage, setInviteCodesPage] = useState(1);
  const [inviteCodesTotalPages, setInviteCodesTotalPages] = useState(1);
  const [newInviteCode, setNewInviteCode] = useState({ code: '', description: '', maxUses: 10, allowedModels: [] as string[] });
  const [showNewCodeForm, setShowNewCodeForm] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);  // 所有可用的模型
  const [editingUserModels, setEditingUserModels] = useState<{ userId: string; models: string[] } | null>(null);
  const [apiProviders, setApiProviders] = useState<Array<{ provider: string; providerName: string; models: string[] }>>([]);
  const [selectedProvider, setSelectedProvider] = useState<string>('');
  
  // API keys state
  const [apiKeys, setApiKeys] = useState<ApiKeyPoolItem[]>([]);
  const [apiKeysPage, setApiKeysPage] = useState(1);
  const [apiKeysTotalPages, setApiKeysTotalPages] = useState(1);
  const [apiUsageStats, setApiUsageStats] = useState<ApiUsageStats | null>(null);
  const [newApiKey, setNewApiKey] = useState({ apiKey: '', description: '', dailyLimit: 1500 });
  const [showNewKeyForm, setShowNewKeyForm] = useState(false);
  
  // Batch import state
  const [showBatchImport, setShowBatchImport] = useState(false);
  const [batchKeys, setBatchKeys] = useState('');
  const [batchValidateFirst, setBatchValidateFirst] = useState(true);
  const [batchImporting, setBatchImporting] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchImportResult | null>(null);
  const [batchDailyLimit, setBatchDailyLimit] = useState<number | ''>(''); // 空表示使用默认值
  const [batchProvider, setBatchProvider] = useState<string>('auto'); // 手动指定厂商
  
  // Key details modal
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [keyDetails, setKeyDetails] = useState<ApiKeyPoolItem | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  
  // Data management state
  const [dataCounts, setDataCounts] = useState<DataCounts | null>(null);
  const [activeDataType, setActiveDataType] = useState<DataType>('conversations');
  const [dataSearch, setDataSearch] = useState('');
  const [dataPage, setDataPage] = useState(1);
  const [dataTotalPages, setDataTotalPages] = useState(1);
  const [dataLoading, setDataLoading] = useState(false);
  
  // Data lists
  const [conversations, setConversations] = useState<AdminConversation[]>([]);
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [cards, setCards] = useState<AdminCard[]>([]);
  const [generatedNotes, setGeneratedNotes] = useState<AdminGeneratedNote[]>([]);
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [documentTasks, setDocumentTasks] = useState<AdminDocumentTask[]>([]);
  
  // Data detail modal
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [selectedDataItem, setSelectedDataItem] = useState<any>(null);
  const [showDataDetail, setShowDataDetail] = useState(false);
  
  // Batch selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  useEffect(() => {
    initialize();
  }, [initialize]);
  
  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/admin');
    }
  }, [isAuthenticated, navigate]);
  
  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
    }
  }, [isAuthenticated, usersPage, inviteCodesPage, apiKeysPage, activeTab]);
  
  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, usersRes, serverRes] = await Promise.all([
        adminApi.getStats(),
        adminApi.getUsers({ page: usersPage, limit: 10 }),
        adminApi.getServerStatus(),
      ]);
      
      setStats(statsRes.data.data ?? null);
      setUsers(usersRes.data.data?.users ?? []);
      setUsersTotalPages(usersRes.data.data?.pagination.totalPages ?? 1);
      setServerStatus(serverRes.data.data ?? null);
      
      // Fetch invite codes if on that tab
      if (activeTab === 'inviteCodes') {
        const [codesRes, providersRes] = await Promise.all([
          adminApi.getInviteCodes({ page: inviteCodesPage, limit: 10 }),
          adminApi.getApiKeyProviders(),
        ]);
        setInviteCodes(codesRes.data.data?.codes ?? []);
        setInviteCodesTotalPages(codesRes.data.data?.pagination.totalPages ?? 1);
        
        // 设置厂商列表
        setApiProviders(providersRes.data.data?.providers ?? []);
        
        // 合并所有模型（用于兼容旧逻辑）
        const allModels = new Set<string>();
        providersRes.data.data?.providers?.forEach(p => {
          p.models.forEach(m => allModels.add(m));
        });
        setAvailableModels(Array.from(allModels).sort());
      }
      
      // Fetch API keys if on that tab
      if (activeTab === 'apiKeys') {
        const [keysRes, usageRes] = await Promise.all([
          adminApi.getApiKeys({ page: apiKeysPage, limit: 10 }),
          adminApi.getApiUsageStats(),
        ]);
        setApiKeys(keysRes.data.data?.keys ?? []);
        setApiKeysTotalPages(keysRes.data.data?.pagination.totalPages ?? 1);
        setApiUsageStats(usageRes.data.data ?? null);
      }
      
      // Fetch available models for user management tab too
      if (activeTab === 'users') {
        const allKeysRes = await adminApi.getApiKeys({ page: 1, limit: 100 });
        const allModels = new Set<string>();
        allKeysRes.data.data?.keys?.forEach(key => {
          key.supportedModels?.forEach(m => allModels.add(m));
        });
        setAvailableModels(Array.from(allModels).sort());
      }
      
      // Fetch data counts if on data management tab
      if (activeTab === 'dataManagement') {
        const countsRes = await adminApi.getDataCounts();
        setDataCounts(countsRes.data.data ?? null);
        await fetchDataByType();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取数据失败');
    } finally {
      setLoading(false);
    }
  };
  
  // Fetch data by type for data management tab
  const fetchDataByType = useCallback(async () => {
    setDataLoading(true);
    setSelectedIds(new Set());
    try {
      const params = { page: dataPage, limit: 20, search: dataSearch || undefined };
      
      switch (activeDataType) {
        case 'conversations': {
          const res = await adminApi.getConversations(params);
          setConversations(res.data.data?.conversations ?? []);
          setDataTotalPages(res.data.data?.pagination.totalPages ?? 1);
          break;
        }
        case 'messages': {
          const res = await adminApi.getMessages(params);
          setMessages(res.data.data?.messages ?? []);
          setDataTotalPages(res.data.data?.pagination.totalPages ?? 1);
          break;
        }
        case 'cards': {
          const res = await adminApi.getCards(params);
          setCards(res.data.data?.cards ?? []);
          setDataTotalPages(res.data.data?.pagination.totalPages ?? 1);
          break;
        }
        case 'generatedNotes': {
          const res = await adminApi.getGeneratedNotes(params);
          setGeneratedNotes(res.data.data?.notes ?? []);
          setDataTotalPages(res.data.data?.pagination.totalPages ?? 1);
          break;
        }
        case 'posts': {
          const res = await adminApi.getPosts(params);
          setPosts(res.data.data?.posts ?? []);
          setDataTotalPages(res.data.data?.pagination.totalPages ?? 1);
          break;
        }
        case 'documentTasks': {
          const res = await adminApi.getDocumentTasks({ page: dataPage, limit: 20 });
          setDocumentTasks(res.data.data?.tasks ?? []);
          setDataTotalPages(res.data.data?.pagination.totalPages ?? 1);
          break;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取数据失败');
    } finally {
      setDataLoading(false);
    }
  }, [activeDataType, dataPage, dataSearch]);
  
  // Create invite code
  const handleCreateInviteCode = async () => {
    try {
      await adminApi.createInviteCode({
        code: newInviteCode.code || undefined,
        description: newInviteCode.description || undefined,
        maxUses: newInviteCode.maxUses,
        allowedModels: newInviteCode.allowedModels.length > 0 ? newInviteCode.allowedModels : undefined,
      });
      setNewInviteCode({ code: '', description: '', maxUses: 10, allowedModels: [] });
      setShowNewCodeForm(false);
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建内测码失败');
    }
  };
  
  // Toggle invite code status
  const handleToggleInviteCode = async (id: string, isActive: boolean) => {
    try {
      await adminApi.updateInviteCode(id, { isActive: !isActive });
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新内测码失败');
    }
  };
  
  // Delete invite code
  const handleDeleteInviteCode = async (id: string) => {
    if (!confirm('确定要删除这个内测码吗？')) return;
    try {
      await adminApi.deleteInviteCode(id);
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除内测码失败');
    }
  };
  
  // Create API key
  const handleCreateApiKey = async () => {
    if (!newApiKey.apiKey) {
      setError('请输入 API 密钥');
      return;
    }
    try {
      await adminApi.createApiKey({
        apiKey: newApiKey.apiKey,
        description: newApiKey.description || undefined,
        dailyLimit: newApiKey.dailyLimit,
      });
      setNewApiKey({ apiKey: '', description: '', dailyLimit: 1500 });
      setShowNewKeyForm(false);
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加 API 密钥失败');
    }
  };
  
  // Toggle API key status
  const handleToggleApiKey = async (id: string, isActive: boolean) => {
    try {
      await adminApi.updateApiKey(id, { isActive: !isActive });
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新 API 密钥失败');
    }
  };
  
  // Delete API key
  const handleDeleteApiKey = async (id: string) => {
    if (!confirm('确定要删除这个 API 密钥吗？')) return;
    try {
      await adminApi.deleteApiKey(id);
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除 API 密钥失败');
    }
  };
  
  // Batch import API keys
  const handleBatchImport = async () => {
    if (!batchKeys.trim()) {
      setError('请输入 API 密钥');
      return;
    }
    
    setBatchImporting(true);
    setBatchResult(null);
    setError('');
    
    try {
      const response = await adminApi.batchImportApiKeys({
        keys: batchKeys,
        validateFirst: batchValidateFirst,
        dailyLimit: batchDailyLimit || undefined, // 传递自定义限制
        provider: batchProvider !== 'auto' ? batchProvider : undefined, // 手动指定厂商
      });
      setBatchResult(response.data.data ?? null);
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '批量导入失败');
    } finally {
      setBatchImporting(false);
    }
  };
  
  // Revalidate API key
  const handleRevalidateKey = async (id: string) => {
    try {
      await adminApi.revalidateApiKey(id);
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '重新验证失败');
    }
  };
  
  // View key details
  const handleViewKeyDetails = async (id: string) => {
    setSelectedKeyId(id);
    setLoadingDetails(true);
    try {
      const response = await adminApi.getApiKeyDetails(id);
      setKeyDetails(response.data.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取详情失败');
    } finally {
      setLoadingDetails(false);
    }
  };
  
  const handleLogout = () => {
    logout();
    navigate('/admin');
  };
  
  const refreshData = () => {
    fetchData();
  };
  
  // ============================================================
  // Data Management Handlers
  // ============================================================
  
  // Change data type
  const handleDataTypeChange = (type: DataType) => {
    setActiveDataType(type);
    setDataPage(1);
    setDataSearch('');
    setSelectedIds(new Set());
  };
  
  // Search data
  const handleDataSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setDataPage(1);
    fetchDataByType();
  };
  
  // Delete single data item
  const handleDeleteDataItem = async (type: DataType, id: string) => {
    if (!confirm('确定要删除此项数据吗？此操作不可撤销。')) return;
    
    try {
      switch (type) {
        case 'conversations':
          await adminApi.deleteConversation(id);
          break;
        case 'messages':
          await adminApi.deleteMessage(id);
          break;
        case 'cards':
          await adminApi.deleteCard(id);
          break;
        case 'generatedNotes':
          await adminApi.deleteGeneratedNote(id);
          break;
        case 'posts':
          await adminApi.deletePost(id);
          break;
        case 'documentTasks':
          await adminApi.deleteDocumentTask(id);
          break;
      }
      // Refresh data counts and list
      const countsRes = await adminApi.getDataCounts();
      setDataCounts(countsRes.data.data ?? null);
      fetchDataByType();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  };
  
  // Batch delete
  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`确定要删除选中的 ${selectedIds.size} 项数据吗？此操作不可撤销。`)) return;
    
    try {
      await adminApi.batchDeleteData(activeDataType, Array.from(selectedIds));
      setSelectedIds(new Set());
      // Refresh data counts and list
      const countsRes = await adminApi.getDataCounts();
      setDataCounts(countsRes.data.data ?? null);
      fetchDataByType();
    } catch (err) {
      setError(err instanceof Error ? err.message : '批量删除失败');
    }
  };
  
  // Toggle selection
  const toggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };
  
  // Select all
  const selectAll = () => {
    let allIds: string[] = [];
    switch (activeDataType) {
      case 'conversations':
        allIds = conversations.map(c => c.id);
        break;
      case 'messages':
        allIds = messages.map(m => m.id);
        break;
      case 'cards':
        allIds = cards.map(c => c.id);
        break;
      case 'generatedNotes':
        allIds = generatedNotes.map(n => n.id);
        break;
      case 'posts':
        allIds = posts.map(p => p.id);
        break;
      case 'documentTasks':
        allIds = documentTasks.map(t => t.id);
        break;
    }
    setSelectedIds(new Set(allIds));
  };
  
  // Clear selection
  const clearSelection = () => {
    setSelectedIds(new Set());
  };
  
  // View data details
  const handleViewDataDetails = async (type: DataType, id: string) => {
    try {
      let details;
      switch (type) {
        case 'conversations':
          details = (await adminApi.getConversationDetails(id)).data.data;
          break;
        case 'cards':
          details = (await adminApi.getCardDetails(id)).data.data;
          break;
        default:
          // For other types, find from current list
          switch (type) {
            case 'messages':
              details = messages.find(m => m.id === id);
              break;
            case 'generatedNotes':
              details = generatedNotes.find(n => n.id === id);
              break;
            case 'posts':
              details = posts.find(p => p.id === id);
              break;
            case 'documentTasks':
              details = documentTasks.find(t => t.id === id);
              break;
          }
      }
      setSelectedDataItem(details);
      setShowDataDetail(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取详情失败');
    }
  };
  
  // Effect: Fetch data when data type or page changes
  useEffect(() => {
    if (activeTab === 'dataManagement') {
      fetchDataByType();
    }
  }, [activeDataType, dataPage, activeTab, fetchDataByType]);
  
  if (!isAuthenticated) {
    return null;
  }
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {/* Header */}
      <header className="bg-slate-800/50 backdrop-blur-xl border-b border-slate-700/50 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <h1 className="text-xl font-bold text-white">管理后台</h1>
            </div>
            <div className="flex items-center space-x-4">
              <button
                onClick={refreshData}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors"
                title="刷新数据"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>
              <button
                onClick={handleLogout}
                className="flex items-center space-x-2 px-4 py-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                <span>退出</span>
              </button>
            </div>
          </div>
        </div>
      </header>
      
      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-400">
            {error}
          </div>
        )}
        
        {/* Tabs */}
        <div className="flex flex-wrap gap-1 mb-6 bg-slate-800/50 rounded-lg p-1 w-fit">
          {[
            { id: 'overview', label: '总览', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
            { id: 'users', label: '用户', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
            { id: 'inviteCodes', label: '内测码', icon: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z' },
            { id: 'apiKeys', label: 'API 密钥', icon: 'M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z' },
            { id: 'dataManagement', label: '数据管理', icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4' },
            { id: 'server', label: '服务器', icon: 'M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabType)}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-indigo-500 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tab.icon} />
              </svg>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
        
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent"></div>
          </div>
        ) : (
          <>
            {/* Overview Tab */}
            {activeTab === 'overview' && stats && (
              <div className="space-y-6">
                {/* User Stats */}
                <div>
                  <h2 className="text-lg font-semibold text-white mb-4">用户统计</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    <StatCard title="总用户数" value={stats.users.total} icon="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" color="indigo" />
                    <StatCard title="今日新增" value={stats.users.today} icon="M12 6v6m0 0v6m0-6h6m-6 0H6" color="green" />
                    <StatCard title="本周新增" value={stats.users.thisWeek} icon="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" color="blue" />
                    <StatCard title="本月新增" value={stats.users.thisMonth} icon="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" color="purple" />
                    <StatCard title="活跃用户" value={stats.users.active} icon="M13 10V3L4 14h7v7l9-11h-7z" color="yellow" />
                  </div>
                </div>
                
                {/* Content Stats */}
                <div>
                  <h2 className="text-lg font-semibold text-white mb-4">内容统计</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard title="对话总数" value={stats.content.conversations} icon="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" color="blue" />
                    <StatCard title="消息总数" value={stats.content.messages} icon="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" color="cyan" />
                    <StatCard title="知识卡片" value={stats.content.cards} icon="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" color="emerald" />
                    <StatCard title="文档任务" value={stats.content.documentTasks} icon="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" color="orange" />
                  </div>
                </div>
                
                {/* More Stats */}
                <div>
                  <h2 className="text-lg font-semibold text-white mb-4">其他数据</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <StatCard title="分区总数" value={stats.content.categories} icon="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" color="pink" />
                    <StatCard title="社区帖子" value={stats.content.posts} icon="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" color="violet" />
                    <StatCard title="生成笔记" value={stats.content.generatedNotes} icon="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" color="rose" />
                  </div>
                </div>
                
                {/* Recent Activity */}
                <div>
                  <h2 className="text-lg font-semibold text-white mb-4">最近24小时</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <StatCard title="新增对话" value={stats.recent.conversations} icon="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" color="teal" />
                    <StatCard title="新增卡片" value={stats.recent.cards} icon="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" color="lime" />
                    <StatCard title="新增帖子" value={stats.recent.posts} icon="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" color="amber" />
                  </div>
                </div>
              </div>
            )}
            
            {/* Users Tab */}
            {activeTab === 'users' && (
              <div className="space-y-4">
                {/* Search */}
                <div className="flex items-center gap-4">
                  <input
                    type="text"
                    placeholder="搜索用户名或邮箱..."
                    className="flex-1 max-w-md px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    onChange={(e) => {
                      // Debounce search
                      const value = e.target.value;
                      setTimeout(() => {
                        adminApi.getUsers({ page: 1, limit: 10, search: value }).then(res => {
                          setUsers(res.data.data?.users ?? []);
                          setUsersTotalPages(res.data.data?.pagination.totalPages ?? 1);
                          setUsersPage(1);
                        });
                      }, 300);
                    }}
                  />
                </div>
                
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-slate-700/50">
                        <tr>
                          <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">用户</th>
                          <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">邮箱</th>
                          <th className="px-6 py-4 text-center text-sm font-medium text-slate-300">类型</th>
                          <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">允许模型</th>
                          <th className="px-6 py-4 text-center text-sm font-medium text-slate-300">数据</th>
                          <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">注册时间</th>
                          <th className="px-6 py-4 text-center text-sm font-medium text-slate-300">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/50">
                        {users.map((user) => (
                          <tr key={user.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-6 py-4">
                              <div className="flex items-center space-x-3">
                                {user.avatar ? (
                                  <img src={user.avatar} alt="" className="w-8 h-8 rounded-full" />
                                ) : (
                                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-sm font-medium">
                                    {user.name?.charAt(0).toUpperCase() || '?'}
                                  </div>
                                )}
                                <span className="text-white font-medium">{user.name}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-slate-400">{user.email}</td>
                            <td className="px-6 py-4 text-center">
                              {user.isBetaUser ? (
                                <div className="space-y-1">
                                  <span className="inline-block px-2 py-0.5 rounded text-xs bg-emerald-500/20 text-emerald-400">
                                    内测用户
                                  </span>
                                  {user.activeApiKey && (
                                    <div className="text-xs text-slate-500">
                                      <span className={`px-1.5 py-0.5 rounded ${providerColors[user.activeApiKey.provider] || providerColors.unknown}`}>
                                        {user.activeApiKey.provider}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-xs bg-slate-600/50 text-slate-400">
                                  普通用户
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              {user.isBetaUser ? (
                                <div className="space-y-1">
                                  {user.allowedModels && user.allowedModels.length > 0 ? (
                                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                                      {user.allowedModels.slice(0, 2).map((model) => (
                                        <span key={model} className="px-1.5 py-0.5 bg-indigo-500/20 text-indigo-400 rounded text-xs truncate max-w-[90px]" title={model}>
                                          {model}
                                        </span>
                                      ))}
                                      {user.allowedModels.length > 2 && (
                                        <span className="px-1.5 py-0.5 bg-slate-700 text-slate-400 rounded text-xs">
                                          +{user.allowedModels.length - 2}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-slate-500 text-xs">不限制</span>
                                  )}
                                  <button
                                    onClick={() => {
                                      // 合并用户 API 密钥支持的模型到可用模型列表
                                      const userModels = user.activeApiKey?.supportedModels || [];
                                      if (userModels.length > 0) {
                                        const merged = new Set([...availableModels, ...userModels]);
                                        setAvailableModels(Array.from(merged).sort());
                                      }
                                      setEditingUserModels({ userId: user.id, models: [...(user.allowedModels || [])] });
                                    }}
                                    className="text-xs text-indigo-400 hover:text-indigo-300"
                                  >
                                    编辑
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-500 text-xs">-</span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <div className="text-xs text-slate-400 space-y-0.5">
                                <div>对话 {user.stats.conversations}</div>
                                <div>卡片 {user.stats.cards}</div>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-slate-400 text-sm">
                              {new Date(user.createdAt).toLocaleDateString('zh-CN')}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <button
                                onClick={async () => {
                                  if (!confirm(`确定要删除用户 ${user.email} 吗？\n\n${user.isBetaUser ? '该用户是内测用户，删除后其 API 密钥分配将被释放。' : ''}\n\n此操作不可撤销！`)) return;
                                  try {
                                    await adminApi.deleteUser(user.id);
                                    alert('用户已删除');
                                    fetchData();
                                  } catch (err) {
                                    setError(err instanceof Error ? err.message : '删除用户失败');
                                  }
                                }}
                                className="px-3 py-1.5 rounded text-xs font-medium bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors"
                              >
                                删除
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  
                  {/* Pagination */}
                  {usersTotalPages > 1 && (
                    <div className="px-6 py-4 border-t border-slate-700/50 flex items-center justify-between">
                      <button
                        onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                        disabled={usersPage === 1}
                        className="px-4 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        上一页
                      </button>
                      <span className="text-slate-400 text-sm">
                        第 {usersPage} / {usersTotalPages} 页
                      </span>
                      <button
                        onClick={() => setUsersPage((p) => Math.min(usersTotalPages, p + 1))}
                        disabled={usersPage === usersTotalPages}
                        className="px-4 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        下一页
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
            
            {/* Server Tab */}
            {activeTab === 'server' && serverStatus && (
              <div className="space-y-6">
                {/* Server Info */}
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">服务器信息</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <InfoItem label="Node.js 版本" value={serverStatus.server.nodeVersion} />
                    <InfoItem label="运行平台" value={serverStatus.server.platform} />
                    <InfoItem label="架构" value={serverStatus.server.arch} />
                    <InfoItem label="运行时间" value={serverStatus.server.uptimeFormatted} />
                  </div>
                </div>
                
                {/* Memory */}
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">内存使用</h3>
                  <div className="mb-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-slate-400">系统内存</span>
                      <span className="text-white">{serverStatus.memory.used} / {serverStatus.memory.total}</span>
                    </div>
                    <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all"
                        style={{ width: `${serverStatus.memory.usagePercent}%` }}
                      />
                    </div>
                    <div className="text-right text-sm text-slate-400 mt-1">{serverStatus.memory.usagePercent}%</div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                    <InfoItem label="堆内存总量" value={serverStatus.memory.process.heapTotal} />
                    <InfoItem label="堆内存使用" value={serverStatus.memory.process.heapUsed} />
                    <InfoItem label="RSS 内存" value={serverStatus.memory.process.rss} />
                    <InfoItem label="外部内存" value={serverStatus.memory.process.external} />
                  </div>
                </div>
                
                {/* Disk Space */}
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">磁盘空间</h3>
                  {serverStatus.disk && serverStatus.disk.map((disk, index) => (
                    <div key={index} className={index > 0 ? 'mt-4 pt-4 border-t border-slate-700/50' : ''}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-slate-400">{disk.path}</span>
                        <span className="text-white">{disk.used} / {disk.total}</span>
                      </div>
                      <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            parseFloat(disk.usagePercent) > 90 
                              ? 'bg-gradient-to-r from-red-500 to-red-600' 
                              : parseFloat(disk.usagePercent) > 70 
                                ? 'bg-gradient-to-r from-yellow-500 to-orange-500'
                                : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                          }`}
                          style={{ width: `${disk.usagePercent}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-sm mt-1">
                        <span className="text-slate-400">剩余 {disk.free}</span>
                        <span className={`${
                          parseFloat(disk.usagePercent) > 90 
                            ? 'text-red-400' 
                            : parseFloat(disk.usagePercent) > 70 
                              ? 'text-yellow-400'
                              : 'text-emerald-400'
                        }`}>{disk.usagePercent}%</span>
                      </div>
                    </div>
                  ))}
                </div>
                
                {/* CPU */}
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">CPU 信息</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <InfoItem label="CPU 核心数" value={serverStatus.cpu.cores.toString()} />
                    <InfoItem label="CPU 型号" value={serverStatus.cpu.model} className="md:col-span-2" />
                  </div>
                  <div className="mt-4">
                    <span className="text-slate-400 text-sm">系统负载 (1/5/15 分钟)</span>
                    <div className="flex items-center space-x-4 mt-2">
                      <span className="px-3 py-1 bg-slate-700/50 rounded-lg text-white">{serverStatus.cpu.loadAverage['1min']}</span>
                      <span className="px-3 py-1 bg-slate-700/50 rounded-lg text-white">{serverStatus.cpu.loadAverage['5min']}</span>
                      <span className="px-3 py-1 bg-slate-700/50 rounded-lg text-white">{serverStatus.cpu.loadAverage['15min']}</span>
                    </div>
                  </div>
                </div>
                
                {/* Database */}
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">数据库状态</h3>
                  <div className="flex items-center space-x-3">
                    <div className={`w-3 h-3 rounded-full ${serverStatus.database.status === 'connected' ? 'bg-green-500' : 'bg-red-500'}`} />
                    <span className={`font-medium ${serverStatus.database.status === 'connected' ? 'text-green-400' : 'text-red-400'}`}>
                      {serverStatus.database.status === 'connected' ? '已连接' : '未连接'}
                    </span>
                  </div>
                </div>
              </div>
            )}
            
            {/* Invite Codes Tab */}
            {activeTab === 'inviteCodes' && (
              <div className="space-y-6">
                {/* Create New Code */}
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-semibold text-white">内测码管理</h2>
                  <button
                    onClick={() => setShowNewCodeForm(!showNewCodeForm)}
                    className="px-4 py-2 rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 transition-colors"
                  >
                    {showNewCodeForm ? '取消' : '生成内测码'}
                  </button>
                </div>
                
                {showNewCodeForm && (
                  <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                    <h3 className="text-white font-medium mb-4">生成新内测码</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-slate-400 text-sm mb-2">内测码 (留空自动生成)</label>
                        <input
                          type="text"
                          value={newInviteCode.code}
                          onChange={(e) => setNewInviteCode({ ...newInviteCode, code: e.target.value.toUpperCase() })}
                          className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          placeholder="留空自动生成"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 text-sm mb-2">描述</label>
                        <input
                          type="text"
                          value={newInviteCode.description}
                          onChange={(e) => setNewInviteCode({ ...newInviteCode, description: e.target.value })}
                          className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          placeholder="用途说明"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 text-sm mb-2">最大使用次数</label>
                        <input
                          type="number"
                          value={newInviteCode.maxUses}
                          onChange={(e) => setNewInviteCode({ ...newInviteCode, maxUses: parseInt(e.target.value) || 1 })}
                          className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          min={1}
                        />
                      </div>
                    </div>
                    
                    {/* 模型限制设置 */}
                    <div className="mt-4 space-y-4">
                      <div>
                        <label className="block text-slate-400 text-sm mb-2">
                          选择 API 厂商
                          <span className="text-slate-500 ml-2">(选择厂商后可设置允许使用的模型)</span>
                        </label>
                        {apiProviders.length > 0 ? (
                          <select
                            value={selectedProvider}
                            onChange={(e) => {
                              setSelectedProvider(e.target.value);
                              // 切换厂商时清空已选模型
                              setNewInviteCode({ ...newInviteCode, allowedModels: [] });
                            }}
                            className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="">不限制厂商和模型</option>
                            {apiProviders.map((p) => (
                              <option key={p.provider} value={p.provider}>
                                {p.providerName} ({p.models.length} 个可用模型)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <p className="text-slate-500 text-sm">暂无可用厂商。请先添加 API 密钥并验证。</p>
                        )}
                      </div>
                      
                      {/* 选择厂商后显示该厂商的模型 */}
                      {selectedProvider && (
                        <div>
                          <label className="block text-slate-400 text-sm mb-2">
                            允许使用的模型
                            <span className="text-slate-500 ml-2">(留空表示该厂商所有模型都可用)</span>
                          </label>
                          {(() => {
                            const providerModels = apiProviders.find(p => p.provider === selectedProvider)?.models || [];
                            return providerModels.length > 0 ? (
                              <div className="space-y-2">
                                <div className="flex gap-2 mb-2">
                                  <button
                                    type="button"
                                    onClick={() => setNewInviteCode({ ...newInviteCode, allowedModels: [...providerModels] })}
                                    className="px-3 py-1 text-xs rounded bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30"
                                  >
                                    全选
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setNewInviteCode({ ...newInviteCode, allowedModels: [] })}
                                    className="px-3 py-1 text-xs rounded bg-slate-600/50 text-slate-400 hover:bg-slate-600"
                                  >
                                    清空
                                  </button>
                                </div>
                                <div className="flex flex-wrap gap-2 p-3 bg-slate-700/30 rounded-lg max-h-48 overflow-y-auto">
                                  {providerModels.map((model) => (
                                    <label key={model} className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={newInviteCode.allowedModels.includes(model)}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            setNewInviteCode({ ...newInviteCode, allowedModels: [...newInviteCode.allowedModels, model] });
                                          } else {
                                            setNewInviteCode({ ...newInviteCode, allowedModels: newInviteCode.allowedModels.filter(m => m !== model) });
                                          }
                                        }}
                                        className="rounded border-slate-600 text-indigo-500 focus:ring-indigo-500"
                                      />
                                      <span className={`px-2 py-1 rounded text-xs ${newInviteCode.allowedModels.includes(model) ? 'bg-indigo-500/20 text-indigo-400' : 'bg-slate-700 text-slate-300'}`}>
                                        {model}
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <p className="text-slate-500 text-sm">该厂商暂无可用模型。请先重新验证 API 密钥。</p>
                            );
                          })()}
                          {newInviteCode.allowedModels.length > 0 && (
                            <p className="text-indigo-400 text-sm mt-2">
                              已选择 {newInviteCode.allowedModels.length} 个模型
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    
                    <div className="mt-4">
                      <button
                        onClick={handleCreateInviteCode}
                        className="px-6 py-2 rounded-lg bg-green-500 text-white hover:bg-green-600 transition-colors"
                      >
                        创建
                      </button>
                    </div>
                  </div>
                )}
                
                {/* Codes List */}
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-slate-700/50">
                        <tr>
                          <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">内测码</th>
                          <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">描述</th>
                          <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">允许模型</th>
                          <th className="px-6 py-4 text-center text-sm font-medium text-slate-300">使用情况</th>
                          <th className="px-6 py-4 text-center text-sm font-medium text-slate-300">状态</th>
                          <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">创建时间</th>
                          <th className="px-6 py-4 text-center text-sm font-medium text-slate-300">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/50">
                        {inviteCodes.map((code) => (
                          <tr key={code.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-6 py-4">
                              <code className="px-2 py-1 bg-slate-700 rounded text-indigo-400 font-mono">{code.code}</code>
                            </td>
                            <td className="px-6 py-4 text-slate-400">{code.description || '-'}</td>
                            <td className="px-6 py-4">
                              {code.allowedModels && code.allowedModels.length > 0 ? (
                                <div className="flex flex-wrap gap-1 max-w-xs">
                                  {code.allowedModels.slice(0, 3).map((model) => (
                                    <span key={model} className="px-2 py-0.5 bg-indigo-500/20 text-indigo-400 rounded text-xs truncate max-w-[120px]" title={model}>
                                      {model}
                                    </span>
                                  ))}
                                  {code.allowedModels.length > 3 && (
                                    <span className="px-2 py-0.5 bg-slate-700 text-slate-400 rounded text-xs">
                                      +{code.allowedModels.length - 3}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-500 text-sm">不限制</span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-center text-slate-300">
                              {code.usedCount} / {code.maxUses}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className={`px-2 py-1 rounded text-xs font-medium ${code.isActive ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                                {code.isActive ? '启用' : '禁用'}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-slate-400">
                              {new Date(code.createdAt).toLocaleDateString('zh-CN')}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-center space-x-2">
                                <button
                                  onClick={() => handleToggleInviteCode(code.id, code.isActive)}
                                  className={`px-3 py-1 rounded text-xs font-medium ${code.isActive ? 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30' : 'bg-green-500/20 text-green-400 hover:bg-green-500/30'}`}
                                >
                                  {code.isActive ? '禁用' : '启用'}
                                </button>
                                <button
                                  onClick={() => handleDeleteInviteCode(code.id)}
                                  className="px-3 py-1 rounded text-xs font-medium bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                >
                                  删除
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {inviteCodes.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                              暂无内测码
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  
                  {/* Pagination */}
                  {inviteCodesTotalPages > 1 && (
                    <div className="px-6 py-4 border-t border-slate-700/50 flex items-center justify-between">
                      <button
                        onClick={() => setInviteCodesPage((p) => Math.max(1, p - 1))}
                        disabled={inviteCodesPage === 1}
                        className="px-4 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        上一页
                      </button>
                      <span className="text-slate-400 text-sm">
                        第 {inviteCodesPage} / {inviteCodesTotalPages} 页
                      </span>
                      <button
                        onClick={() => setInviteCodesPage((p) => Math.min(inviteCodesTotalPages, p + 1))}
                        disabled={inviteCodesPage === inviteCodesTotalPages}
                        className="px-4 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        下一页
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
            
            {/* API Keys Tab */}
            {activeTab === 'apiKeys' && (
              <div className="space-y-6">
                {/* Usage Stats */}
                {apiUsageStats && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                      <StatCard title="API 密钥总数" value={apiUsageStats.keys.total} icon="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" color="indigo" />
                      <StatCard title="可用密钥" value={apiUsageStats.keys.active} icon="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" color="green" />
                      <StatCard title="无效密钥" value={apiUsageStats.keys.invalid || 0} icon="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" color="red" />
                      <StatCard title="内测用户数" value={apiUsageStats.users.betaTotal} icon="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" color="blue" />
                      <StatCard title="今日调用" value={apiUsageStats.usage.todayCalls} icon="M13 10V3L4 14h7v7l9-11h-7z" color="yellow" />
                    </div>
                    
                    {/* Provider breakdown */}
                    {apiUsageStats.keys.byProvider && apiUsageStats.keys.byProvider.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {apiUsageStats.keys.byProvider.map((p) => (
                          <span key={p.provider} className={`px-3 py-1 rounded-lg text-sm ${providerColors[p.provider] || providerColors.unknown}`}>
                            {providerNames[p.provider] || p.provider}: {p.count}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                
                {/* Action Buttons */}
                <div className="flex flex-wrap gap-3 items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">API 密钥池</h2>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setShowBatchImport(!showBatchImport); setShowNewKeyForm(false); }}
                      className={`px-4 py-2 rounded-lg transition-colors ${showBatchImport ? 'bg-slate-600 text-white' : 'bg-emerald-500 text-white hover:bg-emerald-600'}`}
                    >
                      {showBatchImport ? '取消' : '批量导入'}
                    </button>
                    <button
                      onClick={() => { setShowNewKeyForm(!showNewKeyForm); setShowBatchImport(false); }}
                      className={`px-4 py-2 rounded-lg transition-colors ${showNewKeyForm ? 'bg-slate-600 text-white' : 'bg-indigo-500 text-white hover:bg-indigo-600'}`}
                    >
                      {showNewKeyForm ? '取消' : '添加单个'}
                    </button>
                  </div>
                </div>
                
                {/* Batch Import Form */}
                {showBatchImport && (
                  <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                    <h3 className="text-white font-medium mb-2">批量导入 API 密钥</h3>
                    <p className="text-slate-400 text-sm mb-4">
                      每行一个密钥，系统会自动识别厂商（支持 Google/OpenAI/Anthropic/DeepSeek/OpenRouter/通义千问）
                    </p>
                    <textarea
                      value={batchKeys}
                      onChange={(e) => setBatchKeys(e.target.value)}
                      className="w-full h-40 px-4 py-3 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-sm"
                      placeholder="粘贴 API 密钥，每行一个...&#10;&#10;# 以 # 或 // 开头的行会被忽略&#10;AIzaSyxxxxx (Google/Gemini)&#10;sk-xxxxxxxxx (OpenAI/千问)&#10;sk-ant-xxxxxx (Anthropic)"
                    />
                    
                    {/* Options */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                      <div>
                        <label className="block text-slate-400 text-sm mb-2">
                          指定厂商 <span className="text-slate-500">(可选)</span>
                        </label>
                        <select
                          value={batchProvider}
                          onChange={(e) => setBatchProvider(e.target.value)}
                          className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {allProviders.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                        <p className="text-slate-500 text-xs mt-1">
                          千问和OpenAI都以sk-开头，可手动指定
                        </p>
                      </div>
                      <div>
                        <label className="block text-slate-400 text-sm mb-2">
                          每日限制 <span className="text-slate-500">(留空使用默认值)</span>
                        </label>
                        <input
                          type="number"
                          value={batchDailyLimit}
                          onChange={(e) => setBatchDailyLimit(e.target.value ? parseInt(e.target.value) : '')}
                          className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          placeholder="如: 50 (Google免费版)"
                          min={1}
                        />
                        <p className="text-slate-500 text-xs mt-1">
                          参考: Google免费版约50次/天
                        </p>
                      </div>
                      <div className="flex flex-col justify-center">
                        <label className="flex items-center space-x-2 text-slate-400">
                          <input
                            type="checkbox"
                            checked={batchValidateFirst}
                            onChange={(e) => setBatchValidateFirst(e.target.checked)}
                            className="rounded border-slate-600 bg-slate-700 text-indigo-500 focus:ring-indigo-500"
                          />
                          <span className="text-sm">导入前验证密钥有效性</span>
                        </label>
                        <p className="text-slate-500 text-xs mt-1 ml-6">
                          会调用各厂商API验证，可能较慢
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex justify-end mt-4">
                      <button
                        onClick={handleBatchImport}
                        disabled={batchImporting || !batchKeys.trim()}
                        className="px-6 py-2 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        {batchImporting ? '导入中...' : '开始导入'}
                      </button>
                    </div>
                    
                    {/* Batch Result */}
                    {batchResult && (
                      <div className="mt-6 space-y-4">
                        <div className="flex flex-wrap gap-3">
                          <span className="px-3 py-1 rounded bg-slate-700 text-white">
                            总计: {batchResult.summary.total}
                          </span>
                          <span className="px-3 py-1 rounded bg-green-500/20 text-green-400">
                            成功: {batchResult.summary.success}
                          </span>
                          <span className="px-3 py-1 rounded bg-yellow-500/20 text-yellow-400">
                            重复: {batchResult.summary.duplicate}
                          </span>
                          <span className="px-3 py-1 rounded bg-red-500/20 text-red-400">
                            无效: {batchResult.summary.invalid}
                          </span>
                          <span className="px-3 py-1 rounded bg-red-500/20 text-red-400">
                            错误: {batchResult.summary.error}
                          </span>
                        </div>
                        
                        <div className="max-h-64 overflow-y-auto space-y-2">
                          {batchResult.results.map((result, index) => (
                            <div key={index} className={`flex items-center justify-between p-3 rounded-lg ${
                              result.status === 'success' ? 'bg-green-500/10 border border-green-500/30' :
                              result.status === 'duplicate' ? 'bg-yellow-500/10 border border-yellow-500/30' :
                              'bg-red-500/10 border border-red-500/30'
                            }`}>
                              <div className="flex items-center space-x-3">
                                <span className={`px-2 py-0.5 rounded text-xs ${providerColors[result.provider] || providerColors.unknown}`}>
                                  {result.providerName}
                                </span>
                                <code className="text-slate-300 font-mono text-sm">{result.keyPrefix}</code>
                              </div>
                              <span className={`text-sm ${
                                result.status === 'success' ? 'text-green-400' :
                                result.status === 'duplicate' ? 'text-yellow-400' : 'text-red-400'
                              }`}>
                                {result.status === 'success' ? '已添加' : result.error || result.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                
                {/* Single Key Form */}
                {showNewKeyForm && (
                  <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                    <h3 className="text-white font-medium mb-4">添加单个 API 密钥</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-slate-400 text-sm mb-2">API 密钥（自动识别厂商）</label>
                        <input
                          type="text"
                          value={newApiKey.apiKey}
                          onChange={(e) => setNewApiKey({ ...newApiKey, apiKey: e.target.value })}
                          className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          placeholder="粘贴任意厂商的 API 密钥"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-400 text-sm mb-2">每日限制</label>
                        <input
                          type="number"
                          value={newApiKey.dailyLimit}
                          onChange={(e) => setNewApiKey({ ...newApiKey, dailyLimit: parseInt(e.target.value) || 1500 })}
                          className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          min={1}
                        />
                      </div>
                    </div>
                    <div className="mt-4">
                      <label className="block text-slate-400 text-sm mb-2">描述</label>
                      <input
                        type="text"
                        value={newApiKey.description}
                        onChange={(e) => setNewApiKey({ ...newApiKey, description: e.target.value })}
                        className="w-full px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        placeholder="备注说明"
                      />
                    </div>
                    <div className="mt-4">
                      <button
                        onClick={handleCreateApiKey}
                        className="px-6 py-2 rounded-lg bg-green-500 text-white hover:bg-green-600 transition-colors"
                      >
                        添加
                      </button>
                    </div>
                  </div>
                )}
                
                {/* Keys List */}
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-slate-700/50">
                        <tr>
                          <th className="px-4 py-4 text-left text-sm font-medium text-slate-300">厂商</th>
                          <th className="px-4 py-4 text-left text-sm font-medium text-slate-300">密钥</th>
                          <th className="px-4 py-4 text-center text-sm font-medium text-slate-300">使用量</th>
                          <th className="px-4 py-4 text-left text-sm font-medium text-slate-300">分配给</th>
                          <th className="px-4 py-4 text-center text-sm font-medium text-slate-300">状态</th>
                          <th className="px-4 py-4 text-center text-sm font-medium text-slate-300">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/50">
                        {apiKeys.map((key) => (
                          <tr key={key.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-4 py-4">
                              <span className={`px-2 py-1 rounded text-xs font-medium ${providerColors[key.provider] || providerColors.unknown}`}>
                                {providerNames[key.provider] || key.provider}
                              </span>
                            </td>
                            <td className="px-4 py-4">
                              <div>
                                <code className="px-2 py-1 bg-slate-700 rounded text-emerald-400 font-mono text-sm">{key.keyPrefix || key.apiKey}</code>
                                {key.description && (
                                  <p className="text-slate-500 text-xs mt-1">{key.description}</p>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-center">
                              <div className="text-sm">
                                <div className="text-slate-300">{key.currentDailyUsage} / {key.dailyLimit}</div>
                                <div className="text-slate-500 text-xs">今日</div>
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              {key.activeAssignments.length > 0 ? (
                                <div className="space-y-1">
                                  {key.activeAssignments.slice(0, 3).map((a) => (
                                    <div key={a.userId} className="flex items-center gap-2">
                                      <div className="w-5 h-5 rounded-full bg-indigo-500 flex items-center justify-center text-white text-xs">
                                        {a.userName.charAt(0).toUpperCase()}
                                      </div>
                                      <span className="text-slate-300 text-sm truncate max-w-[100px]" title={a.userEmail}>
                                        {a.userName}
                                      </span>
                                      <span className="text-slate-500 text-xs">({a.dailyUsage}次)</span>
                                    </div>
                                  ))}
                                  {key.activeAssignments.length > 3 && (
                                    <span className="text-slate-500 text-xs">+{key.activeAssignments.length - 3} 更多</span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-500 text-sm">未分配</span>
                              )}
                            </td>
                            <td className="px-4 py-4 text-center">
                              <div className="flex flex-col items-center gap-1">
                                {key.isValid === false ? (
                                  <span className="px-2 py-1 rounded text-xs font-medium bg-red-500/20 text-red-400" title={key.validationError}>无效</span>
                                ) : key.isExhausted ? (
                                  <span className="px-2 py-1 rounded text-xs font-medium bg-orange-500/20 text-orange-400">已耗尽</span>
                                ) : key.isActive ? (
                                  <span className="px-2 py-1 rounded text-xs font-medium bg-green-500/20 text-green-400">可用</span>
                                ) : (
                                  <span className="px-2 py-1 rounded text-xs font-medium bg-yellow-500/20 text-yellow-400">禁用</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => handleViewKeyDetails(key.id)}
                                  className="px-2 py-1 rounded text-xs font-medium bg-slate-600/50 text-slate-300 hover:bg-slate-600"
                                  title="查看详情"
                                >
                                  详情
                                </button>
                                <button
                                  onClick={() => handleRevalidateKey(key.id)}
                                  className="px-2 py-1 rounded text-xs font-medium bg-blue-500/20 text-blue-400 hover:bg-blue-500/30"
                                  title="重新验证"
                                >
                                  验证
                                </button>
                                <button
                                  onClick={() => handleToggleApiKey(key.id, key.isActive)}
                                  className={`px-2 py-1 rounded text-xs font-medium ${key.isActive ? 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30' : 'bg-green-500/20 text-green-400 hover:bg-green-500/30'}`}
                                >
                                  {key.isActive ? '禁用' : '启用'}
                                </button>
                                <button
                                  onClick={() => handleDeleteApiKey(key.id)}
                                  className="px-3 py-1 rounded text-xs font-medium bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                >
                                  删除
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {apiKeys.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                              暂无 API 密钥
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  
                  {/* Pagination */}
                  {apiKeysTotalPages > 1 && (
                    <div className="px-6 py-4 border-t border-slate-700/50 flex items-center justify-between">
                      <button
                        onClick={() => setApiKeysPage((p) => Math.max(1, p - 1))}
                        disabled={apiKeysPage === 1}
                        className="px-4 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        上一页
                      </button>
                      <span className="text-slate-400 text-sm">
                        第 {apiKeysPage} / {apiKeysTotalPages} 页
                      </span>
                      <button
                        onClick={() => setApiKeysPage((p) => Math.min(apiKeysTotalPages, p + 1))}
                        disabled={apiKeysPage === apiKeysTotalPages}
                        className="px-4 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        下一页
                      </button>
                    </div>
                  )}
                </div>
                
                {/* Top Users */}
                {apiUsageStats && apiUsageStats.topUsers.length > 0 && (
                  <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-6">
                    <h3 className="text-lg font-semibold text-white mb-4">使用量排行</h3>
                    <div className="space-y-3">
                      {apiUsageStats.topUsers.map((user, index) => (
                        <div key={user.userId} className="flex items-center justify-between p-3 bg-slate-700/30 rounded-lg">
                          <div className="flex items-center space-x-3">
                            <span className="w-6 h-6 rounded-full bg-indigo-500 flex items-center justify-center text-white text-xs font-bold">
                              {index + 1}
                            </span>
                            <div>
                              <p className="text-white font-medium">{user.userName}</p>
                              <p className="text-slate-400 text-sm">{user.userEmail}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-white font-medium">{user.usageCount.toLocaleString()} 次</p>
                            <p className="text-slate-400 text-sm">今日 {user.dailyUsage} 次</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
        
        {/* Data Management Tab */}
        {activeTab === 'dataManagement' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Left Sidebar - Data Types */}
            <div className="lg:col-span-1">
              <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-4 sticky top-4">
                <h3 className="text-white font-medium mb-4">数据类型</h3>
                <div className="space-y-2">
                  {[
                    { id: 'conversations', label: '对话', count: dataCounts?.conversations || 0, icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
                    { id: 'messages', label: '消息', count: dataCounts?.messages || 0, icon: 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z' },
                    { id: 'cards', label: '知识卡片', count: dataCounts?.cards || 0, icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
                    { id: 'generatedNotes', label: '生成笔记', count: dataCounts?.generatedNotes || 0, icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
                    { id: 'posts', label: '帖子', count: dataCounts?.posts || 0, icon: 'M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z' },
                    { id: 'documentTasks', label: '文档任务', count: dataCounts?.documentTasks || 0, icon: 'M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleDataTypeChange(item.id as DataType)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors ${
                        activeDataType === item.id 
                          ? 'bg-indigo-500/20 text-indigo-400' 
                          : 'text-slate-400 hover:bg-slate-700/50 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                        </svg>
                        <span className="text-sm">{item.label}</span>
                      </div>
                      <span className="text-xs bg-slate-700/50 px-2 py-0.5 rounded">
                        {item.count.toLocaleString()}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            
            {/* Right Content - Data List */}
            <div className="lg:col-span-4 space-y-4">
              {/* Search & Actions Bar */}
              <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                <form onSubmit={handleDataSearch} className="flex gap-2 w-full sm:w-auto">
                  <input
                    type="text"
                    value={dataSearch}
                    onChange={(e) => setDataSearch(e.target.value)}
                    placeholder="搜索..."
                    className="flex-1 sm:w-64 px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600/50 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 transition-colors"
                  >
                    搜索
                  </button>
                </form>
                
                {selectedIds.size > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 text-sm">已选择 {selectedIds.size} 项</span>
                    <button
                      onClick={clearSelection}
                      className="px-3 py-1.5 rounded-lg text-sm bg-slate-600/50 text-slate-300 hover:bg-slate-600"
                    >
                      取消选择
                    </button>
                    <button
                      onClick={handleBatchDelete}
                      className="px-3 py-1.5 rounded-lg text-sm bg-red-500/20 text-red-400 hover:bg-red-500/30"
                    >
                      批量删除
                    </button>
                  </div>
                )}
              </div>
              
              {/* Data Table */}
              <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden">
                {dataLoading ? (
                  <div className="flex justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-500 border-t-transparent"></div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-slate-700/50">
                        <tr>
                          <th className="px-4 py-3 text-left">
                            <input
                              type="checkbox"
                              onChange={(e) => e.target.checked ? selectAll() : clearSelection()}
                              checked={selectedIds.size > 0}
                              className="rounded border-slate-600 bg-slate-700 text-indigo-500"
                            />
                          </th>
                          {activeDataType === 'conversations' && (
                            <>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">标题</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">平台</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">用户</th>
                              <th className="px-4 py-3 text-center text-sm font-medium text-slate-300">消息数</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">时间</th>
                            </>
                          )}
                          {activeDataType === 'messages' && (
                            <>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">内容</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">角色</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">对话</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">时间</th>
                            </>
                          )}
                          {activeDataType === 'cards' && (
                            <>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">正面</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">背面</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">用户</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">时间</th>
                            </>
                          )}
                          {activeDataType === 'generatedNotes' && (
                            <>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">标题</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">内容</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">用户</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">时间</th>
                            </>
                          )}
                          {activeDataType === 'posts' && (
                            <>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">标题</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">用户</th>
                              <th className="px-4 py-3 text-center text-sm font-medium text-slate-300">评论/点赞</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">时间</th>
                            </>
                          )}
                          {activeDataType === 'documentTasks' && (
                            <>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">文件名</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">状态</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">用户</th>
                              <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">时间</th>
                            </>
                          )}
                          <th className="px-4 py-3 text-center text-sm font-medium text-slate-300">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/50">
                        {/* Conversations */}
                        {activeDataType === 'conversations' && conversations.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleSelection(item.id)}
                                className="rounded border-slate-600 bg-slate-700 text-indigo-500"
                              />
                            </td>
                            <td className="px-4 py-3 text-white max-w-xs truncate" title={item.title}>{item.title}</td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-1 rounded text-xs bg-slate-600/50 text-slate-300">{item.platform}</span>
                            </td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{item.user?.name || item.user?.email}</td>
                            <td className="px-4 py-3 text-center text-slate-300">{item.messageCount}</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{new Date(item.createdAt).toLocaleDateString('zh-CN')}</td>
                            <td className="px-4 py-3 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  onClick={() => handleViewDataDetails('conversations', item.id)}
                                  className="px-2 py-1 rounded text-xs bg-slate-600/50 text-slate-300 hover:bg-slate-600"
                                >
                                  详情
                                </button>
                                <button
                                  onClick={() => handleDeleteDataItem('conversations', item.id)}
                                  className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                >
                                  删除
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        
                        {/* Messages */}
                        {activeDataType === 'messages' && messages.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleSelection(item.id)}
                                className="rounded border-slate-600 bg-slate-700 text-indigo-500"
                              />
                            </td>
                            <td className="px-4 py-3 text-white max-w-md truncate" title={item.content}>{item.content.substring(0, 100)}...</td>
                            <td className="px-4 py-3">
                              <span className={`px-2 py-1 rounded text-xs ${item.role === 'user' ? 'bg-blue-500/20 text-blue-400' : 'bg-green-500/20 text-green-400'}`}>
                                {item.role}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-400 text-sm truncate max-w-xs" title={item.conversation?.title}>{item.conversation?.title}</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{new Date(item.timestamp).toLocaleDateString('zh-CN')}</td>
                            <td className="px-4 py-3 text-center">
                              <button
                                onClick={() => handleDeleteDataItem('messages', item.id)}
                                className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400 hover:bg-red-500/30"
                              >
                                删除
                              </button>
                            </td>
                          </tr>
                        ))}
                        
                        {/* Cards */}
                        {activeDataType === 'cards' && cards.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleSelection(item.id)}
                                className="rounded border-slate-600 bg-slate-700 text-indigo-500"
                              />
                            </td>
                            <td className="px-4 py-3 text-white max-w-xs truncate" title={item.front}>{item.front}</td>
                            <td className="px-4 py-3 text-slate-400 max-w-xs truncate" title={item.back}>{item.back.substring(0, 50)}...</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{item.user?.name || item.user?.email}</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{new Date(item.createdAt).toLocaleDateString('zh-CN')}</td>
                            <td className="px-4 py-3 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  onClick={() => handleViewDataDetails('cards', item.id)}
                                  className="px-2 py-1 rounded text-xs bg-slate-600/50 text-slate-300 hover:bg-slate-600"
                                >
                                  详情
                                </button>
                                <button
                                  onClick={() => handleDeleteDataItem('cards', item.id)}
                                  className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400 hover:bg-red-500/30"
                                >
                                  删除
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        
                        {/* Generated Notes */}
                        {activeDataType === 'generatedNotes' && generatedNotes.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleSelection(item.id)}
                                className="rounded border-slate-600 bg-slate-700 text-indigo-500"
                              />
                            </td>
                            <td className="px-4 py-3 text-white max-w-xs truncate">{item.title || '未命名'}</td>
                            <td className="px-4 py-3 text-slate-400 max-w-md truncate">{item.content.substring(0, 100)}...</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{item.user?.name || item.user?.email}</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{new Date(item.createdAt).toLocaleDateString('zh-CN')}</td>
                            <td className="px-4 py-3 text-center">
                              <button
                                onClick={() => handleDeleteDataItem('generatedNotes', item.id)}
                                className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400 hover:bg-red-500/30"
                              >
                                删除
                              </button>
                            </td>
                          </tr>
                        ))}
                        
                        {/* Posts */}
                        {activeDataType === 'posts' && posts.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleSelection(item.id)}
                                className="rounded border-slate-600 bg-slate-700 text-indigo-500"
                              />
                            </td>
                            <td className="px-4 py-3 text-white max-w-xs truncate" title={item.title}>{item.title}</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{item.user?.name || item.user?.email}</td>
                            <td className="px-4 py-3 text-center text-slate-300 text-sm">{item.commentCount}/{item.likeCount}</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{new Date(item.createdAt).toLocaleDateString('zh-CN')}</td>
                            <td className="px-4 py-3 text-center">
                              <button
                                onClick={() => handleDeleteDataItem('posts', item.id)}
                                className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400 hover:bg-red-500/30"
                              >
                                删除
                              </button>
                            </td>
                          </tr>
                        ))}
                        
                        {/* Document Tasks */}
                        {activeDataType === 'documentTasks' && documentTasks.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleSelection(item.id)}
                                className="rounded border-slate-600 bg-slate-700 text-indigo-500"
                              />
                            </td>
                            <td className="px-4 py-3 text-white max-w-xs truncate" title={item.fileName}>{item.fileName}</td>
                            <td className="px-4 py-3">
                              <span className={`px-2 py-1 rounded text-xs ${
                                item.status === 'completed' ? 'bg-green-500/20 text-green-400' :
                                item.status === 'failed' ? 'bg-red-500/20 text-red-400' :
                                item.status === 'processing' ? 'bg-blue-500/20 text-blue-400' :
                                'bg-slate-500/20 text-slate-400'
                              }`}>
                                {item.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{item.user?.name || item.user?.email}</td>
                            <td className="px-4 py-3 text-slate-400 text-sm">{new Date(item.createdAt).toLocaleDateString('zh-CN')}</td>
                            <td className="px-4 py-3 text-center">
                              <button
                                onClick={() => handleDeleteDataItem('documentTasks', item.id)}
                                className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400 hover:bg-red-500/30"
                              >
                                删除
                              </button>
                            </td>
                          </tr>
                        ))}
                        
                        {/* Empty State */}
                        {((activeDataType === 'conversations' && conversations.length === 0) ||
                          (activeDataType === 'messages' && messages.length === 0) ||
                          (activeDataType === 'cards' && cards.length === 0) ||
                          (activeDataType === 'generatedNotes' && generatedNotes.length === 0) ||
                          (activeDataType === 'posts' && posts.length === 0) ||
                          (activeDataType === 'documentTasks' && documentTasks.length === 0)) && (
                          <tr>
                            <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                              暂无数据
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                
                {/* Pagination */}
                {dataTotalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-slate-700/50">
                    <p className="text-slate-400 text-sm">
                      第 {dataPage} / {dataTotalPages} 页
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setDataPage(p => Math.max(1, p - 1))}
                        disabled={dataPage === 1}
                        className="px-3 py-1.5 rounded-lg text-sm bg-slate-600/50 text-slate-300 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        上一页
                      </button>
                      <button
                        onClick={() => setDataPage(p => Math.min(dataTotalPages, p + 1))}
                        disabled={dataPage === dataTotalPages}
                        className="px-3 py-1.5 rounded-lg text-sm bg-slate-600/50 text-slate-300 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        下一页
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        
        {/* Data Detail Modal */}
        {showDataDetail && selectedDataItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/70" onClick={() => { setShowDataDetail(false); setSelectedDataItem(null); }} />
            <div className="relative bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-3xl max-h-[80vh] overflow-hidden">
              <div className="sticky top-0 bg-slate-800 border-b border-slate-700 px-6 py-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">数据详情</h3>
                <button
                  onClick={() => { setShowDataDetail(false); setSelectedDataItem(null); }}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="p-6 overflow-y-auto max-h-[calc(80vh-80px)]">
                <pre className="text-slate-300 text-sm whitespace-pre-wrap font-mono bg-slate-900/50 p-4 rounded-lg overflow-x-auto">
                  {JSON.stringify(selectedDataItem, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        )}
        
        {/* Key Details Modal */}
        {selectedKeyId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/70" onClick={() => setSelectedKeyId(null)} />
            <div className="relative bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-2xl max-h-[80vh] overflow-hidden">
              <div className="sticky top-0 bg-slate-800 border-b border-slate-700 px-6 py-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">API 密钥详情</h3>
                <button
                  onClick={() => setSelectedKeyId(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto max-h-[calc(80vh-80px)]">
                {loadingDetails ? (
                  <div className="flex justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-500 border-t-transparent"></div>
                  </div>
                ) : keyDetails ? (
                  <div className="space-y-6">
                    {/* Basic Info */}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-slate-400 text-sm">厂商</p>
                        <span className={`inline-block mt-1 px-3 py-1 rounded text-sm ${providerColors[keyDetails.provider] || providerColors.unknown}`}>
                          {keyDetails.providerName || providerNames[keyDetails.provider] || keyDetails.provider}
                        </span>
                      </div>
                      <div>
                        <p className="text-slate-400 text-sm">密钥</p>
                        <code className="text-emerald-400 font-mono text-sm">{keyDetails.keyPrefix || keyDetails.apiKey}</code>
                      </div>
                      <div>
                        <p className="text-slate-400 text-sm">状态</p>
                        <div className="mt-1">
                          {keyDetails.isValid === false ? (
                            <span className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400">无效</span>
                          ) : keyDetails.isExhausted ? (
                            <span className="px-2 py-1 rounded text-xs bg-orange-500/20 text-orange-400">已耗尽</span>
                          ) : keyDetails.isActive ? (
                            <span className="px-2 py-1 rounded text-xs bg-green-500/20 text-green-400">可用</span>
                          ) : (
                            <span className="px-2 py-1 rounded text-xs bg-yellow-500/20 text-yellow-400">禁用</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <p className="text-slate-400 text-sm">验证时间</p>
                        <p className="text-white text-sm mt-1">
                          {keyDetails.lastValidatedAt 
                            ? new Date(keyDetails.lastValidatedAt).toLocaleString('zh-CN')
                            : '未验证'}
                        </p>
                      </div>
                    </div>
                    
                    {/* Usage Stats */}
                    <div className="bg-slate-700/30 rounded-lg p-4">
                      <h4 className="text-white font-medium mb-3">使用统计</h4>
                      <div className="grid grid-cols-3 gap-4 text-center">
                        <div>
                          <p className="text-2xl font-bold text-white">{keyDetails.currentDailyUsage || 0}</p>
                          <p className="text-slate-400 text-sm">今日使用</p>
                        </div>
                        <div>
                          <p className="text-2xl font-bold text-white">{keyDetails.dailyLimit}</p>
                          <p className="text-slate-400 text-sm">每日限制</p>
                        </div>
                        <div>
                          <p className="text-2xl font-bold text-white">{keyDetails.totalUsage}</p>
                          <p className="text-slate-400 text-sm">累计使用</p>
                        </div>
                      </div>
                    </div>
                    
                    {/* Supported Models */}
                    {keyDetails.supportedModels && keyDetails.supportedModels.length > 0 && (
                      <div>
                        <h4 className="text-white font-medium mb-2">
                          支持的模型
                          <span className="text-slate-400 text-sm font-normal ml-2">（从 API 实时获取）</span>
                        </h4>
                        <div className="mb-3">
                          <label className="text-slate-400 text-sm block mb-1">默认模型</label>
                          <select
                            className="w-full bg-slate-700 text-white rounded-lg px-3 py-2 text-sm border border-slate-600 focus:border-indigo-500 focus:outline-none"
                            value={keyDetails.defaultModel || ''}
                            onChange={async (e) => {
                              const newModel = e.target.value;
                              try {
                                await adminApi.updateApiKey(keyDetails.id, { defaultModel: newModel });
                                setKeyDetails({ ...keyDetails, defaultModel: newModel });
                                alert('默认模型已更新');
                              } catch {
                                alert('更新默认模型失败');
                              }
                            }}
                          >
                            <option value="">-- 请选择默认模型 --</option>
                            {keyDetails.supportedModels.map((model) => (
                              <option key={model} value={model}>{model}</option>
                            ))}
                          </select>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {keyDetails.supportedModels.slice(0, 15).map((model) => (
                            <span key={model} className={`px-2 py-1 rounded text-xs ${model === keyDetails.defaultModel ? 'bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500' : 'bg-slate-700 text-slate-300'}`}>
                              {model}
                              {model === keyDetails.defaultModel && ' ✓'}
                            </span>
                          ))}
                          {keyDetails.supportedModels.length > 15 && (
                            <span className="px-2 py-1 rounded text-xs bg-slate-700 text-slate-400">
                              +{keyDetails.supportedModels.length - 15} 更多
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                    
                    {/* No models available */}
                    {(!keyDetails.supportedModels || keyDetails.supportedModels.length === 0) && (
                      <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3">
                        <p className="text-yellow-400 text-sm">
                          无法获取可用模型列表。可能原因：
                        </p>
                        <ul className="text-yellow-400/70 text-xs mt-1 list-disc list-inside">
                          <li>API 厂商不支持模型列表接口</li>
                          <li>API 密钥权限不足</li>
                          <li>网络连接问题</li>
                        </ul>
                        <p className="text-yellow-400/70 text-xs mt-2">
                          用户使用时将由客户端决定使用的模型。
                        </p>
                      </div>
                    )}
                    
                    {/* Assignments */}
                    {(keyDetails as unknown as { assignments?: { list: Array<{ id: string; user: { name: string; email: string }; isActive: boolean; usageCount: number; dailyUsage: number; createdAt: string }> } }).assignments && (
                      <div>
                        <h4 className="text-white font-medium mb-3">
                          分配记录 ({(keyDetails as unknown as { assignments: { list: Array<unknown> } }).assignments.list.length})
                        </h4>
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {(keyDetails as unknown as { assignments: { list: Array<{ id: string; user: { name: string; email: string }; isActive: boolean; usageCount: number; dailyUsage: number; createdAt: string }> } }).assignments.list.map((assignment) => (
                            <div key={assignment.id} className={`flex items-center justify-between p-3 rounded-lg ${assignment.isActive ? 'bg-green-500/10 border border-green-500/30' : 'bg-slate-700/30'}`}>
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-indigo-500 flex items-center justify-center text-white text-sm font-medium">
                                  {assignment.user.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <p className="text-white text-sm font-medium">{assignment.user.name}</p>
                                  <p className="text-slate-400 text-xs">{assignment.user.email}</p>
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-white text-sm">{assignment.usageCount} 次</p>
                                <p className="text-slate-400 text-xs">今日 {assignment.dailyUsage} 次</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Validation Error */}
                    {keyDetails.validationError && (
                      <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                        <p className="text-red-400 text-sm">{keyDetails.validationError}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-slate-400 text-center py-12">无法加载详情</p>
                )}
              </div>
            </div>
          </div>
        )}
        
        {/* Edit User Allowed Models Modal */}
        {editingUserModels && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/70" onClick={() => setEditingUserModels(null)} />
            <div className="relative bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-lg max-h-[80vh] overflow-hidden">
              <div className="sticky top-0 bg-slate-800 border-b border-slate-700 px-6 py-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">编辑允许使用的模型</h3>
                <button
                  onClick={() => setEditingUserModels(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto max-h-[calc(80vh-140px)]">
                <p className="text-slate-400 text-sm mb-4">
                  选择该用户可以使用的模型。留空表示不限制（可使用 API 密钥支持的所有模型）。
                </p>
                
                {availableModels.length > 0 ? (
                  <div className="space-y-2">
                    {availableModels.map((model) => (
                      <label key={model} className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-700/50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingUserModels.models.includes(model)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditingUserModels({ ...editingUserModels, models: [...editingUserModels.models, model] });
                            } else {
                              setEditingUserModels({ ...editingUserModels, models: editingUserModels.models.filter(m => m !== model) });
                            }
                          }}
                          className="rounded border-slate-600 text-indigo-500 focus:ring-indigo-500"
                        />
                        <span className={`text-sm ${editingUserModels.models.includes(model) ? 'text-indigo-400' : 'text-slate-300'}`}>
                          {model}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-slate-500">暂无可用模型列表。</p>
                    <p className="text-slate-400 text-sm">
                      请前往 <span className="text-indigo-400">API 密钥管理</span> 页面，点击"重新验证"按钮来获取可用模型列表。
                    </p>
                  </div>
                )}
                
                {editingUserModels.models.length > 0 && (
                  <div className="mt-4 p-3 bg-indigo-500/10 rounded-lg border border-indigo-500/30">
                    <p className="text-indigo-400 text-sm">
                      已选择 {editingUserModels.models.length} 个模型
                    </p>
                    <button
                      onClick={() => setEditingUserModels({ ...editingUserModels, models: [] })}
                      className="text-xs text-indigo-300 hover:text-indigo-200 mt-1"
                    >
                      清空选择
                    </button>
                  </div>
                )}
              </div>
              
              <div className="sticky bottom-0 bg-slate-800 border-t border-slate-700 px-6 py-4 flex justify-end gap-3">
                <button
                  onClick={() => setEditingUserModels(null)}
                  className="px-4 py-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
                >
                  取消
                </button>
                <button
                  onClick={async () => {
                    try {
                      await adminApi.updateUser(editingUserModels.userId, { allowedModels: editingUserModels.models });
                      setEditingUserModels(null);
                      fetchData();
                      alert('用户允许使用的模型已更新');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : '更新失败');
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-indigo-500 text-white hover:bg-indigo-600"
                >
                  保存
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// Stat Card Component
function StatCard({ title, value, icon, color }: { title: string; value: number; icon: string; color: string }) {
  const colorClasses: Record<string, string> = {
    indigo: 'from-indigo-500 to-indigo-600',
    green: 'from-green-500 to-green-600',
    blue: 'from-blue-500 to-blue-600',
    purple: 'from-purple-500 to-purple-600',
    yellow: 'from-yellow-500 to-yellow-600',
    cyan: 'from-cyan-500 to-cyan-600',
    emerald: 'from-emerald-500 to-emerald-600',
    orange: 'from-orange-500 to-orange-600',
    pink: 'from-pink-500 to-pink-600',
    violet: 'from-violet-500 to-violet-600',
    rose: 'from-rose-500 to-rose-600',
    teal: 'from-teal-500 to-teal-600',
    lime: 'from-lime-500 to-lime-600',
    amber: 'from-amber-500 to-amber-600',
    red: 'from-red-500 to-red-600',
  };
  
  return (
    <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-slate-400 text-sm">{title}</p>
          <p className="text-2xl font-bold text-white mt-1">{value.toLocaleString()}</p>
        </div>
        <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${colorClasses[color] || colorClasses.indigo} flex items-center justify-center shadow-lg`}>
          <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} />
          </svg>
        </div>
      </div>
    </div>
  );
}

// Info Item Component
function InfoItem({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-slate-400 text-sm">{label}</p>
      <p className="text-white font-medium mt-1 truncate" title={value}>{value}</p>
    </div>
  );
}
