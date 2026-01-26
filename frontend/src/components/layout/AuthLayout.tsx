import { Outlet, Navigate } from 'react-router-dom';
import { SparklesIcon } from '@heroicons/react/24/outline';
import { useAuthStore } from '../../stores/authStore';

export default function AuthLayout() {
  const { isAuthenticated } = useAuthStore();
  
  // Redirect to dashboard if already authenticated
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  
  return (
    <div className="min-h-screen gradient-mesh flex">
      {/* Left side - branding */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-center px-16 bg-surface-900 relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0">
          <div className="absolute top-1/4 -left-1/4 w-96 h-96 bg-primary-500/20 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 -right-1/4 w-96 h-96 bg-primary-600/20 rounded-full blur-3xl" />
        </div>
        
        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center">
              <SparklesIcon className="w-10 h-10 text-white" />
            </div>
            <h1 className="font-display text-4xl font-bold text-white">ChatNote</h1>
          </div>
          
          <p className="text-xl text-surface-300 leading-relaxed max-w-md">
            智能对话笔记管理平台。自动采集、整理、复习你的 AI 对话内容，让知识不再流失。
          </p>
          
          <div className="mt-12 space-y-6">
            {[
              { title: '智能采集', desc: '自动同步浏览器插件中的对话记录' },
              { title: '知识卡片', desc: '将对话转化为可复习的知识卡片' },
              { title: 'AI 助手', desc: '基于你的笔记回答问题，引用来源清晰' },
              { title: '社区分享', desc: '发现和分享优质的知识内容' },
            ].map((feature, i) => (
              <div key={i} className="flex items-start gap-4">
                <div className="w-2 h-2 mt-2 rounded-full bg-primary-500" />
                <div>
                  <h3 className="font-medium text-white">{feature.title}</h3>
                  <p className="text-surface-400 text-sm">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      
      {/* Right side - auth forms */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center justify-center gap-3 mb-8">
            <div className="w-12 h-12 rounded-xl gradient-primary flex items-center justify-center">
              <SparklesIcon className="w-8 h-8 text-white" />
            </div>
            <h1 className="font-display text-2xl font-bold">ChatNote</h1>
          </div>
          
          <Outlet />
        </div>
      </div>
    </div>
  );
}
