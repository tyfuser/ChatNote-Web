import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DocumentTextIcon,
  XMarkIcon,
  ArrowPathIcon,
  TrashIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ClockIcon,
  PlayIcon,
  StopIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { documentApi, type DocumentTask } from '../../services/api';
import { useDocumentTask } from '../../hooks/useDocumentTask';
import DocumentProcessView from './DocumentProcessView';

interface DocumentTaskListProps {
  isOpen: boolean;
  onClose: () => void;
}

const statusLabels: Record<string, string> = {
  pending: '等待中',
  processing: '处理中',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
};

const statusColors: Record<string, string> = {
  pending: 'text-yellow-600 bg-yellow-100 dark:text-yellow-400 dark:bg-yellow-900/30',
  processing: 'text-blue-600 bg-blue-100 dark:text-blue-400 dark:bg-blue-900/30',
  completed: 'text-green-600 bg-green-100 dark:text-green-400 dark:bg-green-900/30',
  failed: 'text-red-600 bg-red-100 dark:text-red-400 dark:bg-red-900/30',
  cancelled: 'text-surface-600 bg-surface-100 dark:text-surface-400 dark:bg-surface-700',
};

function TaskItem({ 
  task, 
  onRefresh,
  onViewProgress,
}: { 
  task: DocumentTask; 
  onRefresh: () => void;
  onViewProgress: (task: DocumentTask) => void;
}) {
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  const handleCancel = async () => {
    setIsCancelling(true);
    try {
      await documentApi.cancelTask(task.id);
      toast.success('任务已取消');
      onRefresh();
    } catch {
      toast.error('取消失败');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      await documentApi.retryTask(task.id);
      toast.success('任务已重新开始');
      onRefresh();
    } catch {
      toast.error('重试失败');
    } finally {
      setIsRetrying(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('确定要删除这个任务吗？')) return;
    setIsDeleting(true);
    try {
      await documentApi.deleteTask(task.id);
      toast.success('任务已删除');
      onRefresh();
    } catch {
      toast.error('删除失败');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleViewResult = () => {
    if (task.conversationId) {
      navigate(`/notes/${task.conversationId}`);
    }
  };

  const progressPercent = task.totalPages > 0 
    ? Math.round((task.currentPage / task.totalPages) * 100) 
    : 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="border border-surface-200 dark:border-surface-700 rounded-lg p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <DocumentTextIcon className="w-4 h-4 text-surface-400 flex-shrink-0" />
            <span className="font-medium truncate">{task.fileName}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${statusColors[task.status]}`}>
              {statusLabels[task.status]}
            </span>
          </div>
          
          <div className="text-xs text-surface-500 mb-2">
            {task.fileType.toUpperCase()} · 
            {task.isBilingual ? ' 双语 · ' : ' '}
            {new Date(task.createdAt).toLocaleString()}
          </div>

          {/* Progress bar for processing tasks */}
          {task.status === 'processing' && (
            <div className="mt-2">
              <div className="flex items-center justify-between text-xs text-surface-500 mb-1">
                <span>处理进度</span>
                <span>{task.currentPage} / {task.totalPages} 页 ({progressPercent}%)</span>
              </div>
              <div className="h-2 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-primary-500 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 0.3 }}
                />
              </div>
            </div>
          )}

          {/* Error message */}
          {task.status === 'failed' && task.error && (
            <div className="mt-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-2 rounded">
              {task.error}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {task.status === 'processing' && (
            <>
              <button
                onClick={() => onViewProgress(task)}
                className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 hover:text-primary-600"
                title="查看进度"
              >
                <EyeIcon className="w-4 h-4" />
              </button>
              <button
                onClick={handleCancel}
                disabled={isCancelling}
                className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 hover:text-red-600"
                title="取消任务"
              >
                {isCancelling ? (
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                ) : (
                  <StopIcon className="w-4 h-4" />
                )}
              </button>
            </>
          )}

          {task.status === 'completed' && task.conversationId && (
            <button
              onClick={handleViewResult}
              className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 hover:text-primary-600"
              title="查看结果"
            >
              <EyeIcon className="w-4 h-4" />
            </button>
          )}

          {(task.status === 'failed' || task.status === 'cancelled') && (
            <button
              onClick={handleRetry}
              disabled={isRetrying}
              className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 hover:text-green-600"
              title="重试"
            >
              {isRetrying ? (
                <ArrowPathIcon className="w-4 h-4 animate-spin" />
              ) : (
                <PlayIcon className="w-4 h-4" />
              )}
            </button>
          )}

          {task.status !== 'processing' && (
            <button
              onClick={handleDelete}
              disabled={isDeleting}
              className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 hover:text-red-600"
              title="删除"
            >
              {isDeleting ? (
                <ArrowPathIcon className="w-4 h-4 animate-spin" />
              ) : (
                <TrashIcon className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function LiveTaskView({ task, onClose }: { task: DocumentTask; onClose: () => void }) {
  const {
    status,
    progress,
    content,
    pageContents,
    error,
    connect,
    disconnect,
  } = useDocumentTask();

  // Connect to WebSocket on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token && task.status === 'processing') {
      connect(task.id, token);
    }
    return () => {
      disconnect();
    };
  }, [task.id, task.status, connect, disconnect]);

  const actualProgress = {
    currentPage: progress.currentPage || task.currentPage,
    totalPages: progress.totalPages || task.totalPages,
  };

  if (status === 'completed') {
    return (
      <div className="p-6 text-center">
        <CheckCircleIcon className="w-16 h-16 mx-auto text-green-500 mb-4" />
        <h3 className="text-lg font-semibold mb-2">处理完成</h3>
        <p className="text-surface-500 mb-4">文档已成功处理，点击关闭查看结果</p>
        <button onClick={onClose} className="btn-primary">
          关闭
        </button>
      </div>
    );
  }

  if (status === 'error' || status === 'failed') {
    return (
      <div className="p-6 text-center">
        <ExclamationCircleIcon className="w-16 h-16 mx-auto text-red-500 mb-4" />
        <h3 className="text-lg font-semibold mb-2">处理失败</h3>
        <p className="text-red-500 mb-4">{error || '未知错误'}</p>
        <button onClick={onClose} className="btn-secondary">
          关闭
        </button>
      </div>
    );
  }

  return (
    <DocumentProcessView
      taskId={task.id}
      fileName={task.fileName}
      fileType={task.fileType}
      fileUrl={documentApi.getFileUrl(task.id)}
      progress={actualProgress}
      content={content}
      pageContents={pageContents}
      onCancel={onClose}
    />
  );
}

export default function DocumentTaskList({ isOpen, onClose }: DocumentTaskListProps) {
  const [tasks, setTasks] = useState<DocumentTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewingTask, setViewingTask] = useState<DocumentTask | null>(null);

  const fetchTasks = async () => {
    try {
      const response = await documentApi.getTasks({ limit: 20 });
      setTasks(response.data.data);
    } catch {
      toast.error('加载任务列表失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchTasks();
      // Poll for updates every 5 seconds
      const interval = setInterval(fetchTasks, 5000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  const processingTasks = tasks.filter(t => t.status === 'processing' || t.status === 'pending');
  const completedTasks = tasks.filter(t => t.status === 'completed');
  const failedTasks = tasks.filter(t => t.status === 'failed' || t.status === 'cancelled');

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="bg-white dark:bg-surface-800 rounded-2xl shadow-xl w-full max-w-2xl max-h-[80vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-surface-200 dark:border-surface-700">
            <h2 className="text-lg font-semibold">文档处理任务</h2>
            <div className="flex items-center gap-2">
              <button
                onClick={fetchTasks}
                className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700"
                title="刷新"
              >
                <ArrowPathIcon className="w-5 h-5" />
              </button>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="p-4 overflow-y-auto max-h-[calc(80vh-64px)]">
            {viewingTask ? (
              <div>
                <button
                  onClick={() => setViewingTask(null)}
                  className="text-sm text-primary-600 hover:text-primary-700 mb-4 flex items-center gap-1"
                >
                  ← 返回列表
                </button>
                <LiveTaskView task={viewingTask} onClose={() => setViewingTask(null)} />
              </div>
            ) : isLoading ? (
              <div className="flex items-center justify-center py-12">
                <ArrowPathIcon className="w-8 h-8 animate-spin text-primary-500" />
              </div>
            ) : tasks.length === 0 ? (
              <div className="text-center py-12 text-surface-500">
                <ClockIcon className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>暂无处理任务</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Processing tasks */}
                {processingTasks.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-surface-500 mb-2 flex items-center gap-2">
                      <ArrowPathIcon className="w-4 h-4 animate-spin" />
                      正在处理 ({processingTasks.length})
                    </h3>
                    <div className="space-y-2">
                      <AnimatePresence>
                        {processingTasks.map((task) => (
                          <TaskItem 
                            key={task.id} 
                            task={task} 
                            onRefresh={fetchTasks}
                            onViewProgress={setViewingTask}
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                )}

                {/* Completed tasks */}
                {completedTasks.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-surface-500 mb-2 flex items-center gap-2">
                      <CheckCircleIcon className="w-4 h-4 text-green-500" />
                      已完成 ({completedTasks.length})
                    </h3>
                    <div className="space-y-2">
                      <AnimatePresence>
                        {completedTasks.map((task) => (
                          <TaskItem 
                            key={task.id} 
                            task={task} 
                            onRefresh={fetchTasks}
                            onViewProgress={setViewingTask}
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                )}

                {/* Failed tasks */}
                {failedTasks.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-surface-500 mb-2 flex items-center gap-2">
                      <ExclamationCircleIcon className="w-4 h-4 text-red-500" />
                      失败/已取消 ({failedTasks.length})
                    </h3>
                    <div className="space-y-2">
                      <AnimatePresence>
                        {failedTasks.map((task) => (
                          <TaskItem 
                            key={task.id} 
                            task={task} 
                            onRefresh={fetchTasks}
                            onViewProgress={setViewingTask}
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// Hook to get active task count for badge
export function useActiveTaskCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const fetchCount = async () => {
      try {
        // Fetch recent tasks and count those that are active
        const response = await documentApi.getTasks({ limit: 50 });
        const activeTasks = response.data.data.filter(
          (t: DocumentTask) => t.status === 'processing' || t.status === 'pending'
        );
        setCount(activeTasks.length);
      } catch {
        // Ignore errors
      }
    };

    fetchCount();
    const interval = setInterval(fetchCount, 10000);
    return () => clearInterval(interval);
  }, []);

  return count;
}
