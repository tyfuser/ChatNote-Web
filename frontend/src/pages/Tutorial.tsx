import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  SparklesIcon,
  PuzzlePieceIcon,
  UserIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  MapIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  PlayIcon,
} from '@heroicons/react/24/outline';

// 教程步骤数据
const tutorialSteps = [
  {
    id: 'welcome',
    title: '欢迎使用 ChatNote',
    description: 'ChatNote 是一款 AI 对话采集助手，帮助你自动保存和整理与 AI 的对话记录，并生成结构化笔记。',
    icon: SparklesIcon,
    content: (
      <div className="relative">
        <div className="w-full aspect-video bg-gradient-to-br from-primary-100 to-primary-50 dark:from-primary-900/30 dark:to-primary-800/20 rounded-2xl flex items-center justify-center overflow-hidden">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="text-center"
          >
            <div className="w-24 h-24 mx-auto mb-4 rounded-2xl gradient-primary flex items-center justify-center shadow-lg">
              <SparklesIcon className="w-12 h-12 text-white" />
            </div>
            <h3 className="text-2xl font-display font-bold text-surface-900 dark:text-white">ChatNote</h3>
            <p className="text-surface-600 dark:text-surface-400 mt-2">AI 对话采集助手</p>
          </motion.div>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-4">
          {[
            { label: '自动采集', desc: '对话自动保存' },
            { label: '智能整理', desc: '分区管理笔记' },
            { label: 'AI 生成', desc: '一键生成导图' },
          ].map((item, i) => (
            <motion.div
              key={item.label}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4 + i * 0.1 }}
              className="text-center p-4 rounded-xl bg-surface-50 dark:bg-surface-800"
            >
              <p className="font-semibold text-surface-900 dark:text-white">{item.label}</p>
              <p className="text-sm text-surface-500 mt-1">{item.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: 'install',
    title: '安装浏览器插件',
    description: '首先，你需要在 Chrome 浏览器中安装 ChatNote 插件。点击下方按钮前往 Chrome 应用商店。',
    icon: PuzzlePieceIcon,
    content: (
      <div className="relative">
        <div className="w-full aspect-video bg-surface-100 dark:bg-surface-800 rounded-2xl overflow-hidden">
          {/* 模拟 Chrome 商店界面 */}
          <div className="h-full flex flex-col">
            <div className="bg-white dark:bg-surface-700 px-4 py-3 border-b border-surface-200 dark:border-surface-600">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-400" />
                <div className="w-3 h-3 rounded-full bg-yellow-400" />
                <div className="w-3 h-3 rounded-full bg-green-400" />
                <div className="flex-1 ml-4 h-8 bg-surface-100 dark:bg-surface-600 rounded-full px-4 flex items-center">
                  <span className="text-xs text-surface-500">chrome.google.com/webstore</span>
                </div>
              </div>
            </div>
            <div className="flex-1 p-6 flex items-center justify-center">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="bg-white dark:bg-surface-700 rounded-xl shadow-lg p-6 max-w-sm w-full"
              >
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-xl gradient-primary flex items-center justify-center flex-shrink-0">
                    <SparklesIcon className="w-8 h-8 text-white" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-semibold text-surface-900 dark:text-white">ChatNote</h4>
                    <p className="text-sm text-surface-500 mt-1">AI 对话采集助手</p>
                    <div className="flex items-center gap-1 mt-2">
                      {[1,2,3,4,5].map(i => (
                        <svg key={i} className="w-4 h-4 text-yellow-400 fill-current" viewBox="0 0 20 20">
                          <path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z" />
                        </svg>
                      ))}
                      <span className="text-xs text-surface-500 ml-1">(128)</span>
                    </div>
                  </div>
                </div>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="w-full mt-4 py-2.5 rounded-lg bg-blue-600 text-white font-medium text-sm"
                >
                  添加至 Chrome
                </motion.button>
              </motion.div>
            </div>
          </div>
        </div>
        <div className="mt-6 flex justify-center">
          <a
            href="https://chromewebstore.google.com/detail/chatnote"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-primary-500 to-primary-600 text-white font-medium hover:from-primary-600 hover:to-primary-700 transition-all shadow-lg shadow-primary-500/25"
          >
            <PuzzlePieceIcon className="w-5 h-5" />
            前往 Chrome 应用商店
            <ArrowRightIcon className="w-4 h-4" />
          </a>
        </div>
      </div>
    ),
  },
  {
    id: 'login',
    title: '登录账号',
    description: '安装插件后，点击浏览器工具栏中的 ChatNote 图标，使用你的账号登录。登录后数据将自动同步。',
    icon: UserIcon,
    content: (
      <div className="relative">
        <div className="w-full aspect-video bg-surface-100 dark:bg-surface-800 rounded-2xl overflow-hidden flex items-center justify-center p-8">
          {/* 模拟插件登录界面 */}
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="bg-white dark:bg-surface-700 rounded-2xl shadow-xl p-6 w-full max-w-xs"
          >
            <div className="text-center mb-6">
              <div className="w-14 h-14 mx-auto rounded-xl gradient-primary flex items-center justify-center">
                <SparklesIcon className="w-7 h-7 text-white" />
              </div>
              <h4 className="font-semibold text-surface-900 dark:text-white mt-3">ChatNote</h4>
              <p className="text-xs text-surface-500">AI 对话采集助手</p>
            </div>
            
            <div className="space-y-3">
              <motion.div
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="h-10 bg-surface-100 dark:bg-surface-600 rounded-lg flex items-center px-3"
              >
                <span className="text-sm text-surface-400">邮箱地址</span>
              </motion.div>
              <motion.div
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="h-10 bg-surface-100 dark:bg-surface-600 rounded-lg flex items-center px-3"
              >
                <span className="text-sm text-surface-400">密码</span>
              </motion.div>
              <motion.div
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="h-10 gradient-primary rounded-lg flex items-center justify-center"
              >
                <span className="text-sm text-white font-medium">登录</span>
              </motion.div>
            </div>
          </motion.div>
        </div>
        <p className="mt-4 text-center text-sm text-surface-500">
          使用与网站相同的账号登录，数据自动同步
        </p>
      </div>
    ),
  },
  {
    id: 'capture',
    title: '采集对话',
    description: '访问豆包、GPTPanda 等 AI 平台进行对话，ChatNote 会自动采集你的对话内容。',
    icon: ChatBubbleLeftRightIcon,
    content: (
      <div className="relative">
        <div className="w-full aspect-video bg-surface-100 dark:bg-surface-800 rounded-2xl overflow-hidden">
          {/* 模拟对话采集动画 */}
          <div className="h-full flex">
            {/* 左侧：模拟 AI 对话界面 */}
            <div className="flex-1 bg-white dark:bg-surface-700 p-4 border-r border-surface-200 dark:border-surface-600">
              <div className="h-6 w-20 bg-surface-200 dark:bg-surface-600 rounded mb-4" />
              <div className="space-y-3">
                <motion.div
                  initial={{ x: -20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.3 }}
                  className="flex justify-end"
                >
                  <div className="bg-primary-500 text-white px-3 py-2 rounded-xl text-xs max-w-[70%]">
                    帮我解释一下 React Hooks
                  </div>
                </motion.div>
                <motion.div
                  initial={{ x: 20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.6 }}
                  className="flex justify-start"
                >
                  <div className="bg-surface-100 dark:bg-surface-600 px-3 py-2 rounded-xl text-xs max-w-[80%] text-surface-700 dark:text-surface-300">
                    React Hooks 是 React 16.8 引入的新特性...
                  </div>
                </motion.div>
              </div>
            </div>
            {/* 右侧：模拟插件面板 */}
            <div className="w-48 bg-surface-50 dark:bg-surface-800 p-3">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-6 h-6 rounded gradient-primary flex items-center justify-center">
                  <SparklesIcon className="w-3 h-3 text-white" />
                </div>
                <span className="text-xs font-medium text-surface-700 dark:text-surface-300">ChatNote</span>
              </div>
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.9 }}
                className="bg-white dark:bg-surface-700 rounded-lg p-2 shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <motion.div
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ repeat: Infinity, duration: 1.5 }}
                    className="w-2 h-2 rounded-full bg-green-500"
                  />
                  <span className="text-[10px] text-surface-600 dark:text-surface-400">已采集 1 条对话</span>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-center gap-4 text-sm text-surface-500">
          <span className="flex items-center gap-1">
            <CheckCircleIcon className="w-4 h-4 text-green-500" />
            支持豆包
          </span>
          <span className="flex items-center gap-1">
            <CheckCircleIcon className="w-4 h-4 text-green-500" />
            支持 GPTPanda
          </span>
          <span className="flex items-center gap-1">
            <CheckCircleIcon className="w-4 h-4 text-green-500" />
            自动同步
          </span>
        </div>
      </div>
    ),
  },
  {
    id: 'notes',
    title: '查看笔记',
    description: '在插件或网站中查看采集的对话，可以按分区整理，添加笔记标注。',
    icon: DocumentTextIcon,
    content: (
      <div className="relative">
        <div className="w-full aspect-video bg-surface-100 dark:bg-surface-800 rounded-2xl overflow-hidden p-4">
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="grid grid-cols-3 gap-3 h-full"
          >
            {[
              { title: 'React 学习', count: 12, color: '#f59e0b' },
              { title: 'Python 技巧', count: 8, color: '#10b981' },
              { title: '项目问题', count: 5, color: '#6366f1' },
            ].map((item, i) => (
              <motion.div
                key={item.title}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 + i * 0.1 }}
                className="bg-white dark:bg-surface-700 rounded-xl p-4 shadow-sm"
              >
                <div className="flex items-center gap-2 mb-3">
                  <div 
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-sm font-medium text-surface-900 dark:text-white">{item.title}</span>
                </div>
                <div className="space-y-2">
                  {[1,2,3].map(j => (
                    <div key={j} className="h-3 bg-surface-100 dark:bg-surface-600 rounded" />
                  ))}
                </div>
                <p className="text-xs text-surface-500 mt-3">{item.count} 条对话</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    ),
  },
  {
    id: 'mindmap',
    title: '生成思维导图',
    description: '选择一个分区，点击生成按钮，AI 会自动分析对话内容，生成结构化的思维导图笔记。',
    icon: MapIcon,
    content: (
      <div className="relative">
        <div className="w-full aspect-video bg-surface-100 dark:bg-surface-800 rounded-2xl overflow-hidden p-6">
          {/* 模拟思维导图生成动画 */}
          <div className="h-full flex items-center justify-center">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: 'spring' }}
              className="relative"
            >
              {/* 中心节点 */}
              <div className="w-32 h-12 gradient-primary rounded-xl flex items-center justify-center shadow-lg">
                <span className="text-white font-medium text-sm">React 学习</span>
              </div>
              
              {/* 分支节点 */}
              {[
                { label: 'Hooks', angle: -60, delay: 0.4 },
                { label: '组件', angle: 0, delay: 0.5 },
                { label: '状态管理', angle: 60, delay: 0.6 },
              ].map((node, i) => (
                <motion.div
                  key={node.label}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: node.delay, type: 'spring' }}
                  className="absolute"
                  style={{
                    left: `${Math.cos(node.angle * Math.PI / 180) * 120 + 64 - 32}px`,
                    top: `${Math.sin(node.angle * Math.PI / 180) * 60 + 24 - 16}px`,
                  }}
                >
                  <div className="w-20 h-8 bg-primary-100 dark:bg-primary-900/50 rounded-lg flex items-center justify-center border border-primary-200 dark:border-primary-800">
                    <span className="text-xs text-primary-700 dark:text-primary-300">{node.label}</span>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </div>
        <div className="mt-4 flex justify-center">
          <motion.div
            animate={{ scale: [1, 1.05, 1] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 text-sm"
          >
            <PlayIcon className="w-4 h-4" />
            一键生成思维导图
          </motion.div>
        </div>
      </div>
    ),
  },
  {
    id: 'complete',
    title: '开始使用',
    description: '恭喜你已经了解了 ChatNote 的核心功能！现在就开始采集你的 AI 对话吧。',
    icon: CheckCircleIcon,
    content: (
      <div className="relative">
        <div className="w-full aspect-video bg-gradient-to-br from-primary-100 to-primary-50 dark:from-primary-900/30 dark:to-primary-800/20 rounded-2xl flex items-center justify-center">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', damping: 10 }}
            className="text-center"
          >
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
              className="w-24 h-24 mx-auto mb-4 rounded-full bg-gradient-to-r from-primary-400 to-primary-600 flex items-center justify-center shadow-lg"
            >
              <CheckCircleIcon className="w-12 h-12 text-white" />
            </motion.div>
            <h3 className="text-2xl font-display font-bold text-surface-900 dark:text-white">准备就绪！</h3>
            <p className="text-surface-600 dark:text-surface-400 mt-2">开始你的智能笔记之旅</p>
          </motion.div>
        </div>
        <div className="mt-6 flex justify-center gap-4">
          <a
            href="https://chromewebstore.google.com/detail/chatnote"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-primary-500 to-primary-600 text-white font-medium hover:from-primary-600 hover:to-primary-700 transition-all shadow-lg shadow-primary-500/25"
          >
            <PuzzlePieceIcon className="w-5 h-5" />
            安装插件
          </a>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-surface-200 dark:bg-surface-700 text-surface-700 dark:text-surface-300 font-medium hover:bg-surface-300 dark:hover:bg-surface-600 transition-all"
          >
            进入仪表盘
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>
      </div>
    ),
  },
];

export default function Tutorial() {
  const [currentStep, setCurrentStep] = useState(0);
  
  const step = tutorialSteps[currentStep];
  const Icon = step.icon;
  
  const goNext = () => {
    if (currentStep < tutorialSteps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };
  
  const goPrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };
  
  return (
    <div className="max-w-4xl mx-auto">
      {/* 页面标题 */}
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold text-surface-900 dark:text-white">
          使用教程
        </h1>
        <p className="text-surface-500 mt-2">
          跟随引导，快速了解 ChatNote 的核心功能
        </p>
      </div>
      
      {/* 进度条 */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-surface-500">
            步骤 {currentStep + 1} / {tutorialSteps.length}
          </span>
          <span className="text-sm text-surface-500">
            {Math.round(((currentStep + 1) / tutorialSteps.length) * 100)}%
          </span>
        </div>
        <div className="h-2 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
          <motion.div
            className="h-full gradient-primary"
            initial={{ width: 0 }}
            animate={{ width: `${((currentStep + 1) / tutorialSteps.length) * 100}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>
      </div>
      
      {/* 步骤指示器 */}
      <div className="flex items-center justify-center gap-2 mb-8">
        {tutorialSteps.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setCurrentStep(i)}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
              i === currentStep
                ? 'gradient-primary text-white shadow-lg shadow-primary-500/25 scale-110'
                : i < currentStep
                ? 'bg-primary-100 dark:bg-primary-900/50 text-primary-600 dark:text-primary-400'
                : 'bg-surface-200 dark:bg-surface-700 text-surface-400'
            }`}
          >
            {i < currentStep ? (
              <CheckCircleIcon className="w-5 h-5" />
            ) : (
              <span className="text-sm font-medium">{i + 1}</span>
            )}
          </button>
        ))}
      </div>
      
      {/* 当前步骤内容 */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.3 }}
          className="card p-8"
        >
          {/* 步骤标题 */}
          <div className="flex items-center gap-4 mb-6">
            <div className="w-14 h-14 rounded-xl gradient-primary flex items-center justify-center shadow-lg shadow-primary-500/25">
              <Icon className="w-7 h-7 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-surface-900 dark:text-white">
                {step.title}
              </h2>
              <p className="text-surface-500 mt-1">
                {step.description}
              </p>
            </div>
          </div>
          
          {/* 步骤内容 */}
          <div className="mb-8">
            {step.content}
          </div>
          
          {/* 导航按钮 */}
          <div className="flex items-center justify-between pt-6 border-t border-surface-200 dark:border-surface-700">
            <button
              onClick={goPrev}
              disabled={currentStep === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ArrowLeftIcon className="w-4 h-4" />
              上一步
            </button>
            
            {currentStep < tutorialSteps.length - 1 ? (
              <button
                onClick={goNext}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl gradient-primary text-white font-medium hover:opacity-90 transition-opacity shadow-lg shadow-primary-500/25"
              >
                下一步
                <ArrowRightIcon className="w-4 h-4" />
              </button>
            ) : (
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl gradient-primary text-white font-medium hover:opacity-90 transition-opacity shadow-lg shadow-primary-500/25"
              >
                开始使用
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
