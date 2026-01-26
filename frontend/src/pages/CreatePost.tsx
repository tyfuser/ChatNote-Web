import { useNavigate } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import PostEditor from '../components/post/PostEditor';

export default function CreatePost() {
  const navigate = useNavigate();
  
  const handleSuccess = (postId: string) => {
    navigate(`/community/post/${postId}`);
  };
  
  const handleCancel = () => {
    navigate('/community');
  };
  
  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate(-1)}
          className="p-2 hover:bg-surface-100 dark:hover:bg-surface-800 rounded-lg transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-display font-bold">发布帖子</h1>
          <p className="text-surface-500">分享你的学习成果和知识笔记</p>
        </div>
      </div>
      
      {/* Editor */}
      <div className="card p-6">
        <PostEditor
          onSuccess={handleSuccess}
          onCancel={handleCancel}
        />
      </div>
    </div>
  );
}
