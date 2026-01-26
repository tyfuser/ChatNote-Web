import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  UserIcon,
  CpuChipIcon,
  PencilIcon,
  TrashIcon,
  CheckIcon,
  XMarkIcon,
  EyeSlashIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { conversationApi } from '../../services/api';
import type { Message } from '../../types';

interface MessageEditorProps {
  conversationId: string;
  messages: Message[];
  onUpdate: () => void;
}

export default function MessageEditor({ conversationId, messages, onUpdate }: MessageEditorProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');

  const handleStartEdit = (msg: Message) => {
    setEditingId(msg.id);
    setEditContent(msg.content);
  };

  const handleSaveEdit = async (messageId: string) => {
    if (!editContent.trim()) {
      toast.error('消息内容不能为空');
      return;
    }

    try {
      await conversationApi.updateMessage(conversationId, messageId, editContent);
      toast.success('消息已更新');
      setEditingId(null);
      onUpdate();
    } catch (error) {
      toast.error('更新失败');
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditContent('');
  };

  const handleDelete = async (messageId: string) => {
    if (!confirm('确定要删除这条消息吗？')) return;

    try {
      await conversationApi.deleteMessage(conversationId, messageId);
      toast.success('消息已删除');
      onUpdate();
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const handleToggleExcluded = async (msg: Message) => {
    try {
      const newValue = !msg.isExcluded;
      await conversationApi.setMessageExcluded(conversationId, msg.id, newValue);
      toast.success(newValue ? '消息已排除' : '消息已恢复');
      onUpdate();
    } catch (error) {
      toast.error('操作失败');
    }
  };

  if (messages.length === 0) {
    return (
      <div className="p-4 text-center text-surface-500 text-sm">
        暂无消息
      </div>
    );
  }

  return (
    <div className="divide-y divide-surface-100 dark:divide-surface-700">
      {messages.map((msg, index) => {
        const isEditing = editingId === msg.id;
        const isExcluded = msg.isExcluded === true;
        const isUser = msg.role === 'user';

        return (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: index * 0.02 }}
            className={`p-4 ${isExcluded ? 'bg-surface-50 dark:bg-surface-800/50 opacity-50' : ''}`}
          >
            <div className="flex items-start gap-3">
              {/* Role icon */}
              <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                isUser 
                  ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400'
                  : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400'
              }`}>
                {isUser ? (
                  <UserIcon className="w-4 h-4" />
                ) : (
                  <CpuChipIcon className="w-4 h-4" />
                )}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-medium text-surface-500">
                    {isUser ? '用户' : 'AI'}
                  </span>
                  {isExcluded && (
                    <span className="text-xs px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400">
                      已排除
                    </span>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="input text-sm resize-none w-full"
                      rows={4}
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleSaveEdit(msg.id)}
                        className="btn-primary text-xs py-1 px-3 flex items-center gap-1"
                      >
                        <CheckIcon className="w-3 h-3" />
                        保存
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="btn-secondary text-xs py-1 px-3 flex items-center gap-1"
                      >
                        <XMarkIcon className="w-3 h-3" />
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className={`text-sm text-surface-700 dark:text-surface-300 whitespace-pre-wrap ${isExcluded ? 'line-through' : ''}`}>
                    {msg.content.length > 500 
                      ? msg.content.substring(0, 500) + '...' 
                      : msg.content}
                  </p>
                )}
              </div>

              {/* Actions */}
              {!isEditing && (
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => handleToggleExcluded(msg)}
                    className={`p-1.5 rounded-lg transition-colors ${
                      isExcluded
                        ? 'bg-green-50 dark:bg-green-900/20 text-green-600 hover:bg-green-100'
                        : 'hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-400 hover:text-orange-500'
                    }`}
                    title={isExcluded ? '恢复消息' : '排除消息'}
                  >
                    {isExcluded ? (
                      <EyeIcon className="w-4 h-4" />
                    ) : (
                      <EyeSlashIcon className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={() => handleStartEdit(msg)}
                    className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-400 hover:text-primary-500 transition-colors"
                    title="编辑消息"
                  >
                    <PencilIcon className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(msg.id)}
                    className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-surface-400 hover:text-red-500 transition-colors"
                    title="删除消息"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
