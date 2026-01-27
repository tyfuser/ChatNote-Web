import { useState, useEffect } from 'react';
import { Dialog } from '@headlessui/react';
import { XMarkIcon, FolderIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import { folderApi } from '../../services/api';
import type { CardFolder, Category, FolderReviewStatus } from '../../types';

interface FolderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  folder?: CardFolder | null;
  categories: Category[];
  selectedCategoryId?: string;
}

const PRESET_COLORS = [
  '#3B82F6', // blue
  '#10B981', // green
  '#F59E0B', // yellow
  '#EF4444', // red
  '#8B5CF6', // purple
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#F97316', // orange
];

const REVIEW_STATUS_OPTIONS: { value: FolderReviewStatus; label: string; description: string }[] = [
  { value: 'normal', label: '正常复习', description: '卡片参与正常复习' },
  { value: 'paused', label: '暂停复习', description: '文件夹内卡片不出现在待复习列表' },
  { value: 'focused', label: '重点关注', description: '优先显示在待复习列表' },
];

export default function FolderModal({
  isOpen,
  onClose,
  onSuccess,
  folder,
  categories,
  selectedCategoryId,
}: FolderModalProps) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [reviewStatus, setReviewStatus] = useState<FolderReviewStatus>('normal');
  const [isLoading, setIsLoading] = useState(false);

  // Initialize form when modal opens or folder changes
  useEffect(() => {
    if (isOpen) {
      if (folder) {
        setName(folder.name);
        setCategoryId(folder.categoryId);
        setColor(folder.color || PRESET_COLORS[0]);
        setReviewStatus(folder.reviewStatus);
      } else {
        setName('');
        setCategoryId(selectedCategoryId || categories[0]?.id || '');
        setColor(PRESET_COLORS[0]);
        setReviewStatus('normal');
      }
    }
  }, [isOpen, folder, categories, selectedCategoryId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!name.trim()) {
      toast.error('请输入文件夹名称');
      return;
    }

    if (!categoryId) {
      toast.error('请选择分区');
      return;
    }

    setIsLoading(true);
    try {
      if (folder) {
        await folderApi.update(folder.id, {
          name: name.trim(),
          color,
          reviewStatus,
        });
        toast.success('文件夹已更新');
      } else {
        await folderApi.create({
          name: name.trim(),
          categoryId,
          color,
        });
        toast.success('文件夹已创建');
      }
      onSuccess();
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.message || '操作失败');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onClose={onClose} className="relative z-50">
      <div className="fixed inset-0 bg-black/30" aria-hidden="true" />
      
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <Dialog.Panel className="mx-auto max-w-md w-full bg-white rounded-xl shadow-xl">
          <div className="flex items-center justify-between p-4 border-b border-gray-200">
            <Dialog.Title className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <FolderIcon className="w-5 h-5" style={{ color }} />
              {folder ? '编辑文件夹' : '新建文件夹'}
            </Dialog.Title>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-500 transition-colors"
            >
              <XMarkIcon className="w-6 h-6" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-4">
            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                文件夹名称
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="输入文件夹名称..."
                autoFocus
              />
            </div>

            {/* Category - only show when creating */}
            {!folder && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  所属分区
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">选择分区</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Color */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                文件夹颜色
              </label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-8 h-8 rounded-full transition-transform ${
                      color === c ? 'ring-2 ring-offset-2 ring-blue-500 scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {/* Review Status - only show when editing */}
            {folder && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  复习状态
                </label>
                <div className="space-y-2">
                  {REVIEW_STATUS_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        reviewStatus === option.value
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="reviewStatus"
                        value={option.value}
                        checked={reviewStatus === option.value}
                        onChange={(e) => setReviewStatus(e.target.value as FolderReviewStatus)}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-medium text-gray-900">{option.label}</div>
                        <div className="text-sm text-gray-500">{option.description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="px-4 py-2 text-white bg-blue-500 rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50"
              >
                {isLoading ? '保存中...' : folder ? '保存' : '创建'}
              </button>
            </div>
          </form>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}
