import { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HomeIcon,
  DocumentTextIcon,
  RectangleStackIcon,
  UserGroupIcon,
  SparklesIcon,
  Cog6ToothIcon,
  Bars3Icon,
  XMarkIcon,
  MoonIcon,
  SunIcon,
  ComputerDesktopIcon,
  ArrowRightOnRectangleIcon,
  MapIcon,
  AcademicCapIcon,
  PuzzlePieceIcon,
} from '@heroicons/react/24/outline';
import { useAuthStore } from '../../stores/authStore';
import { useThemeStore } from '../../stores/themeStore';
import ApiStatusBanner from './ApiStatusBanner';
import clsx from 'clsx';

const navigation = [
  { name: '仪表盘', href: '/', icon: HomeIcon },
  { name: '笔记', href: '/notes', icon: DocumentTextIcon },
  { name: '思维导图', href: '/mindmaps', icon: MapIcon },
  { name: '卡片', href: '/cards', icon: RectangleStackIcon },
  { name: '社区', href: '/community', icon: UserGroupIcon },
  { name: 'AI助手', href: '/ai', icon: SparklesIcon },
  { name: '使用教程', href: '/tutorial', icon: AcademicCapIcon },
];

const themeIcons = {
  light: SunIcon,
  dark: MoonIcon,
  system: ComputerDesktopIcon,
};

export default function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();
  
  const ThemeIcon = themeIcons[theme];
  
  const handleLogout = () => {
    logout();
    navigate('/auth');
  };
  
  return (
    <div className="min-h-screen gradient-mesh">
      {/* Mobile sidebar backdrop */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/50 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>
      
      {/* Sidebar */}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-surface-800 border-r border-surface-200 dark:border-surface-700 transform transition-transform duration-300 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-6 border-b border-surface-200 dark:border-surface-700">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
                <SparklesIcon className="w-6 h-6 text-white" />
              </div>
              <span className="font-display text-xl font-semibold text-surface-900 dark:text-white">
                ChatNote
              </span>
            </div>
            <button
              className="lg:hidden p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700"
              onClick={() => setSidebarOpen(false)}
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
          
          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
            {navigation.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all duration-200',
                    isActive
                      ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400'
                      : 'text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-700/50'
                  )
                }
              >
                <item.icon className="w-5 h-5" />
                {item.name}
              </NavLink>
            ))}
            
            {/* 下载插件入口 */}
            <a
              href="https://chromewebstore.google.com/detail/chatnote"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 px-4 py-3 mt-4 rounded-xl font-medium transition-all duration-200 bg-gradient-to-r from-primary-500 to-primary-600 text-white hover:from-primary-600 hover:to-primary-700 shadow-sm"
            >
              <PuzzlePieceIcon className="w-5 h-5" />
              下载浏览器插件
            </a>
          </nav>
          
          {/* User section */}
          <div className="p-4 border-t border-surface-200 dark:border-surface-700">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-50 dark:bg-surface-700/50">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  className="w-10 h-10 rounded-full"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-primary-500 flex items-center justify-center text-white font-medium">
                  {user?.name?.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-surface-900 dark:text-white truncate">
                  {user?.name}
                </p>
                <p className="text-sm text-surface-500 truncate">
                  {user?.email}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-2 mt-3">
              <button
                onClick={toggleTheme}
                className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
              >
                <ThemeIcon className="w-5 h-5" />
                <span className="text-sm">{theme === 'light' ? '浅色' : theme === 'dark' ? '深色' : '系统'}</span>
              </button>
              <NavLink
                to="/settings"
                className="p-2 rounded-lg text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
              >
                <Cog6ToothIcon className="w-5 h-5" />
              </NavLink>
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg text-surface-600 dark:text-surface-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/30 dark:hover:text-red-400 transition-colors"
              >
                <ArrowRightOnRectangleIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </aside>
      
      {/* Main content */}
      <div className="lg:pl-72">
        {/* API Status Banner for beta users */}
        <ApiStatusBanner />
        
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center h-16 px-4 bg-white/80 dark:bg-surface-800/80 backdrop-blur-lg border-b border-surface-200 dark:border-surface-700">
          <button
            className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700"
            onClick={() => setSidebarOpen(true)}
          >
            <Bars3Icon className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-2 ml-4">
            <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center">
              <SparklesIcon className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-lg font-semibold">ChatNote</span>
          </div>
        </header>
        
        {/* Page content */}
        <main className="p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
