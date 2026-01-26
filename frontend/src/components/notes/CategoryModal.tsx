import { useState, useEffect } from 'react';
import { Dialog } from '@headlessui/react';
import { XMarkIcon, TrashIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { categoryApi } from '../../services/api';

const COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308',
  '#84cc16', '#22c55e', '#10b981', '#14b8a6',
  '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1',
  '#8b5cf6', '#a855f7', '#d946ef', '#ec4899',
];

interface CategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  category?: { id: string; name: string; color: string; description?: string; _count?: { conversations?: number } } | null;
}

export default function CategoryModal({ isOpen, onClose, onSuccess, category }: CategoryModalProps) {
  const [name, setName] = useState(category?.name || '');
  const [color, setColor] = useState(category?.color || COLORS[0]);
  const [description, setDescription] = useState(category?.description || '');
  const [isLoading, setIsLoading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  
  // Update form when category changes
  useEffect(() => {
    if (category) {
      setName(category.name);
      setColor(category.color);
      setDescription(category.description || '');
    } else {
      resetForm();
    }
  }, [category]);
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!name.trim()) {
      toast.error('请输入分区名称');
      return;
    }
    
    setIsLoading(true);
    try {
      if (category) {
        await categoryApi.update(category.id, { name, color, description });
        toast.success('更新成功');
      } else {
        await categoryApi.create({ name, color, description });
        toast.success('创建成功');
      }
      onSuccess();
      resetForm();
    } catch (error) {
      toast.error(category ? '更新失败' : '创建失败');
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleDelete = async () => {
    if (!category) return;
    
    setIsLoading(true);
    try {
      await categoryApi.delete(category.id);
      toast.success('分区已删除');
      onSuccess();
      resetForm();
      setShowDeleteConfirm(false);
    } catch (error) {
      toast.error('删除失败');
    } finally {
      setIsLoading(false);
    }
  };
  
  const resetForm = () => {
    setName('');
    setColor(COLORS[0]);
    setDescription('');
    setShowDeleteConfirm(false);
  };
  
  const handleClose = () => {
    resetForm();
    onClose();
  };
  
  return (
    <Dialog open={isOpen} onClose={handleClose} className="relative z-50">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <Dialog.Panel className="card w-full max-w-md p-6">
          {showDeleteConfirm ? (
            // Delete confirmation view
            <div>
              <div className="flex items-center justify-center w-12 h-12 mx-auto mb-4 rounded-full bg-red-100 dark:bg-red-900/30">
                <ExclamationTriangleIcon className="w-6 h-6 text-red-600 dark:text-red-400" />
              </div>
              <Dialog.Title className="text-lg font-semibold text-center mb-2">
                确定删除分区？
              </Dialog.Title>
              <p className="text-center text-surface-500 mb-6">
                删除「{category?.name}」后，分区内的 {category?._count?.conversations || 0} 篇笔记将变为未分类状态。此操作无法撤销。
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="btn-secondary flex-1"
                  disabled={isLoading}
                >
                  取消
                </button>
                <button
                  onClick={handleDelete}
                  className="btn-danger flex-1"
                  disabled={isLoading}
                >
                  {isLoading ? '删除中...' : '确定删除'}
                </button>
              </div>
            </div>
          ) : (
            // Edit/Create form
            <>
              <div className="flex items-center justify-between mb-6">
                <Dialog.Title className="text-lg font-semibold">
                  {category ? '编辑分区' : '创建分区'}
                </Dialog.Title>
                <div className="flex items-center gap-1">
                  {category && (
                    <button
                      onClick={() => setShowDeleteConfirm(true)}
                      className="p-2 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                      title="删除分区"
                    >
                      <TrashIcon className="w-5 h-5" />
                    </button>
                  )}
                  <button
                    onClick={handleClose}
                    className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>
              
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">名称</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input"
                    placeholder="分区名称"
                    autoFocus
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-2">颜色</label>
                  <div className="grid grid-cols-8 gap-2">
                    {COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        className={`w-8 h-8 rounded-full transition-transform ${
                          color === c ? 'ring-2 ring-offset-2 ring-surface-900 dark:ring-white scale-110' : 'hover:scale-110'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-2">描述（可选）</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={2}
                    className="input resize-none"
                    placeholder="简单描述这个分区..."
                  />
                </div>
                
                {/* Preview */}
                <div className="p-4 rounded-xl bg-surface-50 dark:bg-surface-700">
                  <p className="text-sm text-surface-500 mb-2">预览</p>
                  <div className="flex items-center gap-2">
                    <div
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="font-medium">{name || '分区名称'}</span>
                  </div>
                </div>
                
                <div className="flex justify-end gap-3 pt-4">
                  <button type="button" onClick={handleClose} className="btn-secondary">
                    取消
                  </button>
                  <button type="submit" disabled={isLoading} className="btn-primary">
                    {isLoading ? '处理中...' : category ? '更新' : '创建'}
                  </button>
                </div>
              </form>
            </>
          )}
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}
