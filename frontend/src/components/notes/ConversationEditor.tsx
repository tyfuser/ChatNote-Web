import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  XCircleIcon,
  ChatBubbleLeftRightIcon,
  PencilIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { CheckCircleIcon as CheckCircleSolidIcon } from '@heroicons/react/24/solid';
import toast from 'react-hot-toast';
import { conversationApi } from '../../services/api';
import type { Conversation } from '../../types';
import MessageEditor from './MessageEditor';

interface ConversationEditorProps {
  conversations: Conversation[];
  onUpdate: () => void;
}

export default function ConversationEditor({ conversations, onUpdate }: ConversationEditorProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [editingAnnotation, setEditingAnnotation] = useState<string | null>(null);
  const [annotationText, setAnnotationText] = useState('');

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleMeaningful = async (conv: Conversation) => {
    try {
      const newValue = !conv.isMeaningful;
      await conversationApi.setMeaningful(conv.id, newValue);
      toast.success(newValue ? '已标记为有意义' : '已标记为无意义');
      onUpdate();
    } catch (error) {
      toast.error('操作失败');
    }
  };

  const handleStartEditAnnotation = (conv: Conversation) => {
    setEditingAnnotation(conv.id);
    setAnnotationText(conv.annotation || '');
  };

  const handleSaveAnnotation = async (convId: string) => {
    try {
      await conversationApi.setAnnotation(convId, annotationText);
      toast.success('注释已保存');
      setEditingAnnotation(null);
      onUpdate();
    } catch (error) {
      toast.error('保存失败');
    }
  };

  const handleCancelAnnotation = () => {
    setEditingAnnotation(null);
    setAnnotationText('');
  };

  const handleDeleteConversation = async (convId: string) => {
    if (!confirm('确定要删除这个对话吗？此操作不可撤销。')) return;
    
    try {
      await conversationApi.delete(convId);
      toast.success('对话已删除');
      onUpdate();
    } catch (error) {
      toast.error('删除失败');
    }
  };

  if (conversations.length === 0) {
    return (
      <div className="text-center py-12">
        <ChatBubbleLeftRightIcon className="w-16 h-16 mx-auto mb-4 text-surface-300" />
        <h3 className="text-lg font-semibold mb-2">暂无对话</h3>
        <p className="text-surface-500">
          请先选择一个分区查看对话
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Stats bar */}
      <div className="flex items-center gap-4 px-4 py-2 bg-surface-50 dark:bg-surface-800 rounded-lg text-sm">
        <span className="text-surface-600 dark:text-surface-400">
          共 <span className="font-semibold text-surface-900 dark:text-white">{conversations.length}</span> 个对话
        </span>
        <span className="text-green-600 dark:text-green-400">
          <CheckCircleSolidIcon className="w-4 h-4 inline mr-1" />
          {conversations.filter(c => c.isMeaningful !== false).length} 个有意义
        </span>
        <span className="text-red-500 dark:text-red-400">
          <XCircleIcon className="w-4 h-4 inline mr-1" />
          {conversations.filter(c => c.isMeaningful === false).length} 个已排除
        </span>
      </div>

      {/* Conversation list */}
      {conversations.map((conv) => {
        const isExpanded = expandedIds.has(conv.id);
        const isMeaningful = conv.isMeaningful !== false;
        const isEditingAnnotation = editingAnnotation === conv.id;

        return (
          <motion.div
            key={conv.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`card overflow-hidden ${!isMeaningful ? 'opacity-60' : ''}`}
          >
            {/* Conversation header */}
            <div className="flex items-start gap-3 p-4">
              {/* Meaningful checkbox */}
              <button
                onClick={() => handleToggleMeaningful(conv)}
                className={`mt-1 flex-shrink-0 transition-colors ${
                  isMeaningful
                    ? 'text-green-500 hover:text-green-600'
                    : 'text-surface-400 hover:text-surface-500'
                }`}
                title={isMeaningful ? '点击标记为无意义' : '点击标记为有意义'}
              >
                {isMeaningful ? (
                  <CheckCircleSolidIcon className="w-6 h-6" />
                ) : (
                  <XCircleIcon className="w-6 h-6" />
                )}
              </button>

              {/* Expand/collapse button */}
              <button
                onClick={() => toggleExpand(conv.id)}
                className="mt-1 flex-shrink-0 text-surface-400 hover:text-surface-600"
              >
                {isExpanded ? (
                  <ChevronDownIcon className="w-5 h-5" />
                ) : (
                  <ChevronRightIcon className="w-5 h-5" />
                )}
              </button>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`badge text-xs ${
                    conv.platform === 'chatgpt' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' :
                    conv.platform === 'claude' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' :
                    conv.platform === 'gemini' ? 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300' :
                    'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                  }`}>
                    {conv.platform}
                  </span>
                  <span className="text-xs text-surface-500">
                    {conv._count?.messages || conv.messages?.length || 0} 条消息
                  </span>
                </div>
                <h3 className={`font-semibold truncate ${!isMeaningful ? 'line-through text-surface-400' : ''}`}>
                  {conv.title}
                </h3>
                
                {/* Annotation display/edit */}
                {isEditingAnnotation ? (
                  <div className="mt-2">
                    <textarea
                      value={annotationText}
                      onChange={(e) => setAnnotationText(e.target.value)}
                      placeholder="添加注释..."
                      className="input text-sm resize-none"
                      rows={2}
                      autoFocus
                    />
                    <div className="flex gap-2 mt-2">
                      <button
                        onClick={() => handleSaveAnnotation(conv.id)}
                        className="btn-primary text-xs py-1 px-3"
                      >
                        保存
                      </button>
                      <button
                        onClick={handleCancelAnnotation}
                        className="btn-secondary text-xs py-1 px-3"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : conv.annotation ? (
                  <p className="mt-1 text-sm text-primary-600 dark:text-primary-400 italic">
                    💬 {conv.annotation}
                  </p>
                ) : null}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  onClick={() => handleStartEditAnnotation(conv)}
                  className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 hover:text-primary-500 transition-colors"
                  title="添加注释"
                >
                  <PencilIcon className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDeleteConversation(conv.id)}
                  className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-surface-500 hover:text-red-500 transition-colors"
                  title="删除对话"
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Expanded message list */}
            <AnimatePresence>
              {isExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="border-t border-surface-200 dark:border-surface-700 overflow-hidden"
                >
                  <div className="max-h-[60vh] overflow-y-auto">
                    <MessageEditor
                      conversationId={conv.id}
                      messages={conv.messages || []}
                      onUpdate={onUpdate}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
    </div>
  );
}
