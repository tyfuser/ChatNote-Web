import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  UserCircleIcon,
  ArrowPathIcon,
  CloudArrowDownIcon,
  CloudArrowUpIcon,
  TrashIcon,
  SparklesIcon,
  KeyIcon,
  EyeIcon,
  EyeSlashIcon,
  ChevronDownIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { useAuthStore } from '../stores/authStore';
import { conversationApi, settingsApi } from '../services/api';

interface AISettings {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  selectedModel?: string;
}

interface AIModel {
  id: string;
  name: string;
}

const AI_PROVIDERS = [
  // 国内可用
  { id: 'deepseek', name: 'DeepSeek (推荐)', baseUrl: 'https://api.deepseek.com', domestic: true },
  { id: 'qwen', name: '通义千问 (阿里云)', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', domestic: true },
  { id: 'zhipu', name: '智谱 AI (GLM)', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', domestic: true },
  // 需要代理
  { id: 'openai', name: 'OpenAI (需代理)', baseUrl: 'https://api.openai.com/v1', domestic: false },
  { id: 'google', name: 'Google Gemini (需代理)', baseUrl: '', domestic: false },
  { id: 'anthropic', name: 'Anthropic Claude (需代理)', baseUrl: 'https://api.anthropic.com', domestic: false },
  // 自定义
  { id: 'custom', name: '自定义 (OpenAI 兼容)', baseUrl: '', domestic: true },
];

export default function Settings() {
  const { user, updateProfile } = useAuthStore();
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing] = useState(false);
  
  // AI Settings state
  const [aiSettings, setAiSettings] = useState<AISettings>({
    provider: '',
    apiKey: '',
    baseUrl: '',
    selectedModel: '',
  });
  const [showApiKey, setShowApiKey] = useState(false);
  const [isLoadingAI, setIsLoadingAI] = useState(true);
  const [isSavingAI, setIsSavingAI] = useState(false);
  const [models, setModels] = useState<AIModel[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);

  // Load AI settings on mount
  useEffect(() => {
    loadAISettings();
  }, []);

  const loadAISettings = async () => {
    try {
      const res = await settingsApi.getAISettings();
      if (res.data.data) {
        setAiSettings(res.data.data);
      }
    } catch (error) {
      console.error('Failed to load AI settings:', error);
    } finally {
      setIsLoadingAI(false);
    }
  };

  const fetchModels = async (provider?: string, apiKey?: string, baseUrl?: string) => {
    const providerToUse = provider || aiSettings.provider;
    const apiKeyToUse = apiKey || aiSettings.apiKey;
    const baseUrlToUse = baseUrl ?? aiSettings.baseUrl;
    
    if (!providerToUse || !apiKeyToUse || apiKeyToUse.includes('***')) {
      setModels([]);
      return;
    }

    setIsLoadingModels(true);
    try {
      const res = await settingsApi.fetchModels({
        provider: providerToUse,
        apiKey: apiKeyToUse,
        baseUrl: baseUrlToUse,
      });
      if (res.data.data?.models) {
        setModels(res.data.data.models);
      }
    } catch (error: any) {
      console.error('Failed to fetch models:', error);
      toast.error(error.message || '获取模型列表失败');
      setModels([]);
    } finally {
      setIsLoadingModels(false);
    }
  };

  const handleSaveAISettings = async () => {
    setIsSavingAI(true);
    try {
      await settingsApi.updateAISettings(aiSettings);
      toast.success('AI 设置已保存');
      // Reload to get masked key
      loadAISettings();
    } catch (error) {
      toast.error('保存失败');
    } finally {
      setIsSavingAI(false);
    }
  };

  const handleClearAISettings = async () => {
    if (!confirm('确定要清除 AI 设置吗？')) return;
    
    try {
      await settingsApi.deleteAISettings();
      setAiSettings({
        provider: '',
        apiKey: '',
        baseUrl: '',
        selectedModel: '',
      });
      toast.success('AI 设置已清除');
    } catch (error) {
      toast.error('清除失败');
    }
  };
  
  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      await updateProfile({ name, bio });
      toast.success('保存成功');
    } catch (error) {
      toast.error('保存失败');
    } finally {
      setIsSaving(false);
    }
  };
  
  const handleExportData = async () => {
    try {
      const res = await conversationApi.download();
      const data = res.data.data;
      
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chatnote-export-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      
      toast.success('导出成功');
    } catch (error) {
      toast.error('导出失败');
    }
  };
  
  const handleSyncFromExtension = () => {
    toast.loading(
      '请在浏览器插件中点击"同步到云端"按钮来上传数据',
      { duration: 5000 }
    );
  };
  
  const handleSyncToExtension = () => {
    toast.loading(
      '请在浏览器插件中点击"从云端同步"按钮来下载数据',
      { duration: 5000 }
    );
  };
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-2xl mx-auto space-y-6"
    >
      <h1 className="text-2xl font-display font-bold">设置</h1>
      
      {/* Profile */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-6">
          <UserCircleIcon className="w-5 h-5" />
          个人资料
        </h2>
        
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="w-16 h-16 rounded-full"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-primary-500 flex items-center justify-center text-white text-xl font-medium">
                {user?.name?.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-medium">{user?.email}</p>
              <p className="text-sm text-surface-500">
                注册于 {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '-'}
              </p>
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-2">昵称</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
              placeholder="你的昵称"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-2">个人简介</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              className="input resize-none"
              placeholder="介绍一下自己..."
            />
          </div>
          
          <div className="flex justify-end">
            <button
              onClick={handleSaveProfile}
              disabled={isSaving}
              className="btn-primary"
            >
              {isSaving ? '保存中...' : '保存'}
            </button>
          </div>
        </div>
      </div>
      
      {/* AI Settings */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-6">
          <SparklesIcon className="w-5 h-5" />
          AI 设置
        </h2>

        {isLoadingAI ? (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-6 w-6 border-2 border-primary-500 border-t-transparent"></div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-surface-500 text-sm">
              配置 AI 服务以启用思维导图生成功能。设置会同步到浏览器插件。
            </p>

            <div>
              <label className="block text-sm font-medium mb-2">AI 服务商</label>
              <select
                value={aiSettings.provider}
                onChange={(e) => {
                  const provider = AI_PROVIDERS.find(p => p.id === e.target.value);
                  setAiSettings({
                    ...aiSettings,
                    provider: e.target.value,
                    baseUrl: provider?.baseUrl || aiSettings.baseUrl,
                  });
                }}
                className="input"
              >
                <option value="">请选择...</option>
                {AI_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {/* 代理提示 */}
              {aiSettings.provider && AI_PROVIDERS.find(p => p.id === aiSettings.provider)?.domestic === false && (
                <div className="mt-2 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    ⚠️ 国内服务器无法直接访问此服务，请使用 API 中转服务并在下方填写 Base URL。
                  </p>
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                    推荐中转：api2d.com、openai-sb.com，或自建代理
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">API 密钥</label>
              <div className="relative">
                <KeyIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-surface-400" />
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={aiSettings.apiKey}
                  onChange={(e) => setAiSettings({ ...aiSettings, apiKey: e.target.value })}
                  className="input pl-10 pr-10"
                  placeholder="sk-..."
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-600"
                >
                  {showApiKey ? (
                    <EyeSlashIcon className="w-5 h-5" />
                  ) : (
                    <EyeIcon className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            {/* 显示 Base URL 输入：自定义或需要代理的服务 */}
            {(aiSettings.provider === 'custom' || 
              (aiSettings.provider && AI_PROVIDERS.find(p => p.id === aiSettings.provider)?.domestic === false)) && (
              <div>
                <label className="block text-sm font-medium mb-2">
                  API 基础 URL {aiSettings.provider !== 'custom' && <span className="text-amber-600">(使用代理时必填)</span>}
                </label>
                <input
                  type="text"
                  value={aiSettings.baseUrl || ''}
                  onChange={(e) => setAiSettings({ ...aiSettings, baseUrl: e.target.value })}
                  className="input"
                  placeholder={aiSettings.provider === 'custom' ? 'https://api.example.com/v1' : '例如：https://api.api2d.com/v1'}
                />
                {aiSettings.provider !== 'custom' && (
                  <p className="text-xs text-surface-500 mt-1">
                    留空则使用官方 API 地址（需要服务器可访问）
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium mb-2">模型</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <select
                    value={aiSettings.selectedModel || ''}
                    onChange={(e) => setAiSettings({ ...aiSettings, selectedModel: e.target.value })}
                    className="input appearance-none pr-10"
                    disabled={isLoadingModels}
                  >
                    <option value="">
                      {isLoadingModels ? '加载中...' : models.length > 0 ? '请选择模型...' : '点击右侧按钮获取模型'}
                    </option>
                    {models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}
                      </option>
                    ))}
                    {/* 如果当前选择的模型不在列表中，也显示它 */}
                    {aiSettings.selectedModel && !models.find(m => m.id === aiSettings.selectedModel) && (
                      <option value={aiSettings.selectedModel}>
                        {aiSettings.selectedModel}
                      </option>
                    )}
                  </select>
                  <ChevronDownIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-surface-400 pointer-events-none" />
                </div>
                <button
                  type="button"
                  onClick={() => fetchModels()}
                  disabled={isLoadingModels || !aiSettings.provider || !aiSettings.apiKey || aiSettings.apiKey.includes('***')}
                  className="btn-secondary px-3 whitespace-nowrap"
                  title="获取可用模型列表"
                >
                  {isLoadingModels ? (
                    <ArrowPathIcon className="w-5 h-5 animate-spin" />
                  ) : (
                    <ArrowPathIcon className="w-5 h-5" />
                  )}
                </button>
              </div>
              {!aiSettings.apiKey || aiSettings.apiKey.includes('***') ? (
                <p className="text-xs text-surface-500 mt-1">
                  请先输入 API 密钥，然后点击按钮获取可用模型
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={handleClearAISettings}
                className="text-sm text-red-500 hover:text-red-600"
              >
                清除设置
              </button>
              <button
                onClick={handleSaveAISettings}
                disabled={isSavingAI}
                className="btn-primary"
              >
                {isSavingAI ? '保存中...' : '保存 AI 设置'}
              </button>
            </div>
          </div>
        )}
      </div>
      
      {/* Data Sync */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-6">
          <ArrowPathIcon className="w-5 h-5" />
          数据同步
        </h2>
        
        <div className="space-y-4">
          <p className="text-surface-500 text-sm">
            在浏览器插件和网站之间同步你的笔记数据
          </p>
          
          {user?.lastSyncAt && (
            <p className="text-sm text-surface-500">
              上次同步: {new Date(user.lastSyncAt).toLocaleString()}
            </p>
          )}
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={handleSyncFromExtension}
              disabled={isSyncing}
              className="btn-secondary flex items-center justify-center gap-2"
            >
              <CloudArrowUpIcon className="w-5 h-5" />
              从插件上传
            </button>
            
            <button
              onClick={handleSyncToExtension}
              disabled={isSyncing}
              className="btn-secondary flex items-center justify-center gap-2"
            >
              <CloudArrowDownIcon className="w-5 h-5" />
              下载到插件
            </button>
          </div>
        </div>
      </div>
      
      {/* Export */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-6">
          <CloudArrowDownIcon className="w-5 h-5" />
          数据导出
        </h2>
        
        <div className="space-y-4">
          <p className="text-surface-500 text-sm">
            导出你的所有笔记数据为 JSON 格式
          </p>
          
          <button onClick={handleExportData} className="btn-secondary">
            <CloudArrowDownIcon className="w-5 h-5 mr-2" />
            导出所有数据
          </button>
        </div>
      </div>
      
      {/* Danger Zone */}
      <div className="card p-6 border-red-200 dark:border-red-900">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-6 text-red-500">
          <TrashIcon className="w-5 h-5" />
          危险区域
        </h2>
        
        <div className="space-y-4">
          <p className="text-surface-500 text-sm">
            删除账户将清除所有数据，此操作不可恢复
          </p>
          
          <button
            onClick={() => toast.error('请联系管理员删除账户')}
            className="btn-danger"
          >
            <TrashIcon className="w-5 h-5 mr-2" />
            删除账户
          </button>
        </div>
      </div>
    </motion.div>
  );
}
