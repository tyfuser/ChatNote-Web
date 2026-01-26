import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import toast from 'react-hot-toast';

export default function AuthCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setToken, fetchUser } = useAuthStore();
  
  useEffect(() => {
    const token = searchParams.get('token');
    const error = searchParams.get('message');
    
    if (error) {
      toast.error(decodeURIComponent(error));
      navigate('/auth');
      return;
    }
    
    if (token) {
      setToken(token);
      fetchUser().then(() => {
        toast.success('登录成功');
        navigate('/');
      }).catch(() => {
        toast.error('获取用户信息失败');
        navigate('/auth');
      });
    } else {
      navigate('/auth');
    }
  }, [searchParams, navigate, setToken, fetchUser]);
  
  return (
    <div className="flex flex-col items-center justify-center p-8">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent mb-4"></div>
      <p className="text-surface-600">正在完成登录...</p>
    </div>
  );
}
