import { useState, useEffect, useCallback, useRef } from 'react';
import { Dialog } from '@headlessui/react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  XMarkIcon,
  DocumentTextIcon,
  ArrowUpTrayIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ArrowPathIcon,
  ChevronDownIcon,
  CpuChipIcon,
  DocumentIcon,
  LanguageIcon,
  FolderIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { documentApi, categoryApi, settingsApi, type DocumentTask } from '../../services/api';
import type { Category } from '../../types';
import { useDocumentTask } from '../../hooks/useDocumentTask';
import DocumentProcessView from './DocumentProcessView';

interface AIModel {
  id: string;
  name: string;
}

const AI_PROVIDERS = [
  { id: 'openai', name: 'OpenAI' },
  { id: 'anthropic', name: 'Anthropic (Claude)' },
  { id: 'google', name: 'Google (Gemini)' },
  { id: 'deepseek', name: 'DeepSeek' },
];

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.doc', '.pptx', '.ppt'];
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

interface DocumentUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (conversationId?: string) => void;
}

type UploadState = 'idle' | 'uploading' | 'processing' | 'success' | 'error';

export default function DocumentUploadModal({
  isOpen,
  onClose,
  onSuccess,
}: DocumentUploadModalProps) {
  // File state
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Options state
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [isBilingual, setIsBilingual] = useState(false);
  
  // AI configuration state
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [models, setModels] = useState<AIModel[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [hasUserSettings, setHasUserSettings] = useState(false);
  
  // Upload state
  const [state, setState] = useState<UploadState>('idle');
  const [error, setError] = useState('');
  const [taskId, setTaskId] = useState<string | null>(null);
  const [task, setTask] = useState<DocumentTask | null>(null);
  
  // WebSocket hook for real-time updates
  const { progress, content, status, pageContents, connect, disconnect } = useDocumentTask();

  // Fetch categories and AI settings when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchCategories();
      loadAISettings();
    }
  }, [isOpen]);
  
  // Connect to WebSocket when task starts
  useEffect(() => {
    if (taskId && state === 'processing') {
      const token = localStorage.getItem('token');
      if (token) {
        connect(taskId, token);
      }
    }
    
    return () => {
      disconnect();
    };
  }, [taskId, state, connect, disconnect]);
  
  // Update state based on WebSocket status
  useEffect(() => {
    if (status === 'completed') {
      setState('success');
    } else if (status === 'failed' || status === 'cancelled') {
      setState('error');
      setError(status === 'cancelled' ? '任务已取消' : '处理失败');
    }
  }, [status]);

  const fetchCategories = async () => {
    try {
      const res = await categoryApi.getAll();
      setCategories(res.data.data);
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  };

  const loadAISettings = async () => {
    try {
      const res = await settingsApi.getAISettings();
      if (res.data.data?.provider && res.data.data?.selectedModel) {
        setSelectedProvider(res.data.data.provider);
        setSelectedModel(res.data.data.selectedModel);
        setHasUserSettings(true);
        fetchModels(res.data.data.provider);
      }
    } catch (err) {
      console.error('Failed to load AI settings:', err);
    }
  };

  const fetchModels = async (provider: string) => {
    if (!provider) return;
    
    setIsLoadingModels(true);
    try {
      const settingsRes = await settingsApi.getFullAISettings();
      const settings = settingsRes.data.data;
      
      if (!settings?.apiKey) {
        setModels([]);
        return;
      }
      
      const res = await settingsApi.fetchModels({
        provider,
        apiKey: settings.apiKey,
        baseUrl: settings.baseUrl,
      });
      
      if (res.data.data?.models) {
        setModels(res.data.data.models);
      }
    } catch (err) {
      console.error('Failed to fetch models:', err);
      setModels([]);
    } finally {
      setIsLoadingModels(false);
    }
  };

  const handleProviderChange = (provider: string) => {
    setSelectedProvider(provider);
    setSelectedModel('');
    setModels([]);
    if (provider) {
      fetchModels(provider);
    }
  };

  // File handling
  const validateFile = (file: File): string | null => {
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return `不支持的文件格式。支持的格式：${ALLOWED_EXTENSIONS.join(', ')}`;
    }
    if (file.size > MAX_FILE_SIZE) {
      return `文件过大。最大支持 ${MAX_FILE_SIZE / 1024 / 1024}MB`;
    }
    return null;
  };

  const handleFileSelect = (selectedFile: File) => {
    const error = validateFile(selectedFile);
    if (error) {
      toast.error(error);
      return;
    }
    setFile(selectedFile);
    setError('');
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelect(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) {
      toast.error('请先选择文件');
      return;
    }
    
    setState('uploading');
    setError('');
    
    try {
      const res = await documentApi.upload(file, {
        categoryId: selectedCategoryId || undefined,
        isBilingual,
        aiProvider: selectedProvider || undefined,
        aiModel: selectedModel || undefined,
      });
      
      const { taskId: newTaskId } = res.data.data;
      setTaskId(newTaskId);
      setState('processing');
      toast.success('文档已上传，开始处理...');
    } catch (err: any) {
      setState('error');
      setError(err.message || '上传失败');
      toast.error(err.message || '上传失败');
    }
  };

  const handleCancel = async () => {
    if (taskId) {
      try {
        await documentApi.cancelTask(taskId);
        toast.success('任务已取消');
      } catch (err) {
        console.error('Failed to cancel task:', err);
      }
    }
    handleClose();
  };

  const handleClose = () => {
    setState('idle');
    setFile(null);
    setTaskId(null);
    setTask(null);
    setError('');
    setSelectedCategoryId('');
    setIsBilingual(false);
    disconnect();
    onClose();
  };

  const handleComplete = () => {
    onSuccess?.(task?.conversationId || undefined);
    handleClose();
  };

  const getFileIcon = () => {
    if (!file) return <DocumentIcon className="w-12 h-12 text-surface-400" />;
    
    const ext = file.name.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'pdf':
        return <DocumentTextIcon className="w-12 h-12 text-red-500" />;
      case 'doc':
      case 'docx':
        return <DocumentTextIcon className="w-12 h-12 text-blue-500" />;
      case 'ppt':
      case 'pptx':
        return <DocumentTextIcon className="w-12 h-12 text-orange-500" />;
      default:
        return <DocumentIcon className="w-12 h-12 text-surface-400" />;
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (
    <Dialog open={isOpen} onClose={state === 'processing' ? () => {} : handleClose} className="relative z-50">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />

      <div className="fixed inset-0 flex items-center justify-center p-4">
        <Dialog.Panel className={`card w-full ${state === 'processing' ? 'max-w-4xl' : 'max-w-2xl'} max-h-[85vh] overflow-hidden flex flex-col transition-all duration-300`}>
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-surface-200 dark:border-surface-700">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center">
                <DocumentTextIcon className="w-5 h-5 text-white" />
              </div>
              <div>
                <Dialog.Title className="text-lg font-semibold">
                  文档解析
                </Dialog.Title>
                <p className="text-sm text-surface-500">
                  上传 PDF、Word 或 PPT 文档，AI 将逐页生成详细讲解
                </p>
              </div>
            </div>
            {state !== 'processing' && (
              <button
                onClick={handleClose}
                className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            <AnimatePresence mode="wait">
              {/* Upload State */}
              {(state === 'idle' || state === 'uploading') && (
                <motion.div
                  key="upload"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  {/* File Drop Zone */}
                  <div
                    onDragEnter={handleDrag}
                    onDragLeave={handleDrag}
                    onDragOver={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`
                      border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all
                      ${dragActive 
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20' 
                        : file 
                          ? 'border-green-400 bg-green-50 dark:bg-green-900/20'
                          : 'border-surface-300 dark:border-surface-600 hover:border-primary-400 hover:bg-surface-50 dark:hover:bg-surface-700/50'}
                    `}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ALLOWED_EXTENSIONS.join(',')}
                      onChange={handleInputChange}
                      className="hidden"
                    />
                    
                    <div className="flex flex-col items-center gap-3">
                      {file ? (
                        <>
                          {getFileIcon()}
                          <div>
                            <p className="font-medium text-surface-800 dark:text-surface-200">
                              {file.name}
                            </p>
                            <p className="text-sm text-surface-500">
                              {formatFileSize(file.size)}
                            </p>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setFile(null);
                            }}
                            className="text-sm text-red-500 hover:text-red-600"
                          >
                            更换文件
                          </button>
                        </>
                      ) : (
                        <>
                          <ArrowUpTrayIcon className="w-12 h-12 text-surface-400" />
                          <div>
                            <p className="font-medium text-surface-800 dark:text-surface-200">
                              拖拽文件到此处，或点击选择
                            </p>
                            <p className="text-sm text-surface-500 mt-1">
                              支持 PDF、Word (DOC/DOCX)、PowerPoint (PPT/PPTX)，最大 50MB
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Options */}
                  <div className="space-y-4">
                    {/* Category Selection */}
                    <div>
                      <label className="flex items-center gap-2 text-sm font-medium mb-2">
                        <FolderIcon className="w-4 h-4" />
                        保存到分区（可选）
                      </label>
                      <select
                        value={selectedCategoryId}
                        onChange={(e) => setSelectedCategoryId(e.target.value)}
                        className="input"
                      >
                        <option value="">不指定分区</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Bilingual Toggle */}
                    <div className="flex items-center justify-between p-4 rounded-xl bg-surface-50 dark:bg-surface-700/50">
                      <div className="flex items-center gap-3">
                        <LanguageIcon className="w-5 h-5 text-surface-500" />
                        <div>
                          <p className="font-medium">双语讲解</p>
                          <p className="text-sm text-surface-500">
                            英文文档将同时提供中英文讲解
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => setIsBilingual(!isBilingual)}
                        className={`
                          relative w-12 h-6 rounded-full transition-colors
                          ${isBilingual ? 'bg-primary-500' : 'bg-surface-300 dark:bg-surface-600'}
                        `}
                      >
                        <span
                          className={`
                            absolute top-1 w-4 h-4 bg-white rounded-full transition-transform
                            ${isBilingual ? 'left-7' : 'left-1'}
                          `}
                        />
                      </button>
                    </div>

                    {/* AI Configuration */}
                    <div className="p-4 rounded-xl bg-surface-50 dark:bg-surface-700/50 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-medium text-surface-700 dark:text-surface-300">
                        <CpuChipIcon className="w-4 h-4" />
                        AI 模型设置
                        {hasUserSettings && (
                          <span className="text-xs text-surface-500 font-normal">
                            (已加载您的默认配置)
                          </span>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-surface-500 mb-1">服务商</label>
                          <div className="relative">
                            <select
                              value={selectedProvider}
                              onChange={(e) => handleProviderChange(e.target.value)}
                              className="input text-sm appearance-none pr-8"
                            >
                              <option value="">使用默认</option>
                              {AI_PROVIDERS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400 pointer-events-none" />
                          </div>
                        </div>
                        
                        <div>
                          <label className="block text-xs text-surface-500 mb-1">模型</label>
                          <div className="relative">
                            <select
                              value={selectedModel}
                              onChange={(e) => setSelectedModel(e.target.value)}
                              className="input text-sm appearance-none pr-8"
                              disabled={isLoadingModels || !selectedProvider}
                            >
                              <option value="">
                                {isLoadingModels ? '加载中...' : '使用默认'}
                              </option>
                              {models.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}
                                </option>
                              ))}
                              {selectedModel && !models.find(m => m.id === selectedModel) && (
                                <option value={selectedModel}>{selectedModel}</option>
                              )}
                            </select>
                            <ChevronDownIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400 pointer-events-none" />
                          </div>
                        </div>
                      </div>
                      
                      {!hasUserSettings && (
                        <p className="text-xs text-surface-500">
                          提示：您可以在「设置」中配置默认 AI 服务商和模型
                        </p>
                      )}
                    </div>

                    {/* Info Box */}
                    <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
                      <p className="text-sm text-blue-800 dark:text-blue-200">
                        <strong>处理说明：</strong>上传后将在后台逐页解析文档，每一页都会生成详细的 AI 讲解。
                        处理过程中您可以关闭此窗口，处理完成后会自动保存为对话记录。
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Processing State */}
              {state === 'processing' && (
                <motion.div
                  key="processing"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="h-full"
                >
                  <DocumentProcessView
                    taskId={taskId!}
                    fileName={file?.name || '文档'}
                    fileType={task?.fileType || file?.name.split('.').pop()?.toLowerCase() || 'pdf'}
                    fileUrl={taskId ? documentApi.getFileUrl(taskId) : undefined}
                    progress={progress}
                    content={content}
                    pageContents={pageContents}
                    onCancel={handleCancel}
                  />
                </motion.div>
              )}

              {/* Success State */}
              {state === 'success' && (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex flex-col items-center justify-center py-12"
                >
                  <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mb-4">
                    <CheckCircleIcon className="w-8 h-8 text-green-600 dark:text-green-400" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">处理完成！</h3>
                  <p className="text-surface-500 text-center mb-6">
                    文档已成功解析并生成讲解笔记。
                    <br />
                    共处理 {progress.totalPages} 页内容。
                  </p>
                  <button onClick={handleComplete} className="btn-primary">
                    查看生成的笔记
                  </button>
                </motion.div>
              )}

              {/* Error State */}
              {state === 'error' && (
                <motion.div
                  key="error"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex flex-col items-center justify-center py-12"
                >
                  <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mb-4">
                    <ExclamationCircleIcon className="w-8 h-8 text-red-600 dark:text-red-400" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">处理失败</h3>
                  <p className="text-surface-500 text-center mb-4">{error || '发生未知错误'}</p>
                  <div className="flex gap-3">
                    <button onClick={handleClose} className="btn-secondary">
                      关闭
                    </button>
                    <button
                      onClick={() => {
                        setState('idle');
                        setError('');
                      }}
                      className="btn-primary"
                    >
                      重新上传
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Footer */}
          {state === 'idle' && (
            <div className="flex justify-end gap-3 p-6 border-t border-surface-200 dark:border-surface-700">
              <button onClick={handleClose} className="btn-secondary">
                取消
              </button>
              <button
                onClick={handleUpload}
                disabled={!file}
                className="btn-primary"
              >
                <ArrowUpTrayIcon className="w-5 h-5 mr-2" />
                开始处理
              </button>
            </div>
          )}

          {state === 'uploading' && (
            <div className="flex justify-center p-6 border-t border-surface-200 dark:border-surface-700">
              <div className="flex items-center gap-2 text-surface-500">
                <ArrowPathIcon className="w-5 h-5 animate-spin" />
                正在上传...
              </div>
            </div>
          )}

          {state === 'processing' && (
            <div className="flex justify-between items-center p-6 border-t border-surface-200 dark:border-surface-700">
              <p className="text-sm text-surface-500">
                处理中... 您可以关闭此窗口，处理会在后台继续进行
              </p>
              <div className="flex gap-3">
                <button onClick={handleCancel} className="btn-secondary text-red-500">
                  取消处理
                </button>
                <button onClick={handleClose} className="btn-secondary">
                  后台运行
                </button>
              </div>
            </div>
          )}
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}
