import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  DocumentTextIcon,
  ArrowPathIcon,
  StopIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckCircleIcon,
  Bars3BottomLeftIcon,
  DocumentIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
} from '@heroicons/react/24/outline';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from 'react-resizable-panels';
import DocumentViewer from './DocumentViewer';

interface PageContent {
  pageNumber: number;
  content: string;
  isComplete: boolean;
}

interface DocumentProcessViewProps {
  taskId: string;
  fileName: string;
  fileType?: string;
  fileUrl?: string;
  progress: {
    currentPage: number;
    totalPages: number;
  };
  content: string;
  pageContents: PageContent[];
  onCancel: () => void;
}

type ViewMode = 'split' | 'content' | 'document';

export default function DocumentProcessView({
  taskId,
  fileName,
  fileType = 'pdf',
  fileUrl,
  progress,
  content,
  pageContents,
  onCancel,
}: DocumentProcessViewProps) {
  const [selectedPage, setSelectedPage] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  
  // Construct file URL if not provided
  const documentFileUrl = fileUrl || `/api/document/tasks/${taskId}/file`;
  
  // Auto-scroll to bottom when new content arrives
  useEffect(() => {
    if (contentRef.current && !selectedPage) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight;
    }
  }, [content, selectedPage]);
  
  // Calculate progress percentage
  const progressPercent = progress.totalPages > 0 
    ? Math.round((progress.currentPage / progress.totalPages) * 100) 
    : 0;
  
  // Get content to display
  const displayContent = selectedPage !== null
    ? pageContents.find(p => p.pageNumber === selectedPage)?.content || ''
    : content;
  
  // Navigate pages
  const goToPreviousPage = () => {
    if (selectedPage === null) {
      if (pageContents.length > 0) {
        setSelectedPage(pageContents[pageContents.length - 1].pageNumber);
      }
    } else if (selectedPage > 1) {
      setSelectedPage(selectedPage - 1);
    }
  };
  
  const goToNextPage = () => {
    if (selectedPage !== null) {
      const nextPage = pageContents.find(p => p.pageNumber === selectedPage + 1);
      if (nextPage) {
        setSelectedPage(nextPage.pageNumber);
      } else {
        setSelectedPage(null); // Go to live view
      }
    }
  };
  
  const goToLive = () => {
    setSelectedPage(null);
  };

  const handlePageChange = (page: number) => {
    // Find closest page with content
    const pageWithContent = pageContents.find(p => p.pageNumber === page);
    if (pageWithContent) {
      setSelectedPage(page);
    }
  };

  const isProcessing = progress.currentPage < progress.totalPages || progress.currentPage === 0;

  // Content panel
  const ContentPanel = () => (
    <div className="flex flex-col h-full">
      {/* Page Navigation */}
      {pageContents.length > 0 && (
        <div className="flex items-center gap-2 mb-3 overflow-x-auto pb-2 flex-shrink-0">
          {pageContents.map((page) => (
            <button
              key={page.pageNumber}
              onClick={() => setSelectedPage(page.pageNumber)}
              className={`
                flex-shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors
                ${selectedPage === page.pageNumber
                  ? 'bg-primary-500 text-white'
                  : page.isComplete
                    ? 'bg-surface-100 dark:bg-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-600'
                    : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'}
              `}
            >
              第 {page.pageNumber} 页
              {!page.isComplete && (
                <ArrowPathIcon className="inline w-3 h-3 ml-1 animate-spin" />
              )}
            </button>
          ))}
          
          {selectedPage !== null && (
            <button
              onClick={goToLive}
              className="flex-shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 hover:bg-green-200 dark:hover:bg-green-900/50 transition-colors"
            >
              实时
              <span className="inline-block w-2 h-2 ml-1.5 bg-green-500 rounded-full animate-pulse" />
            </button>
          )}
        </div>
      )}
      
      {/* Content Display */}
      <div
        ref={contentRef}
        className="flex-1 rounded-xl border border-surface-200 dark:border-surface-700 overflow-y-auto bg-white dark:bg-surface-800"
      >
        {displayContent ? (
          <div className="p-4 prose-chatnote">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{displayContent}</ReactMarkdown>
            
            {/* Streaming indicator */}
            {selectedPage === null && isProcessing && progress.currentPage > 0 && (
              <div className="flex items-center gap-2 mt-4 text-primary-500">
                <span className="inline-block w-2 h-2 bg-primary-500 rounded-full animate-pulse" />
                <span className="text-sm">正在生成...</span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full py-12 text-surface-400">
            <DocumentTextIcon className="w-12 h-12 mb-3" />
            <p>等待 AI 生成内容...</p>
          </div>
        )}
      </div>

      {/* Page Navigation Controls */}
      {pageContents.length > 0 && (
        <div className="flex items-center justify-between mt-3 flex-shrink-0">
          <button
            onClick={goToPreviousPage}
            disabled={selectedPage === 1 || (selectedPage === null && pageContents.length === 0)}
            className="btn-secondary text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ChevronLeftIcon className="w-4 h-4 mr-1" />
            上一页
          </button>
          
          <span className="text-sm text-surface-500">
            {selectedPage !== null 
              ? `第 ${selectedPage} 页`
              : '实时预览'}
          </span>
          
          <button
            onClick={goToNextPage}
            disabled={selectedPage === null || !pageContents.find(p => p.pageNumber === (selectedPage || 0) + 1)}
            className="btn-secondary text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            下一页
            <ChevronRightIcon className="w-4 h-4 ml-1" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className={`flex flex-col ${isFullscreen ? 'fixed inset-0 z-50 bg-white dark:bg-surface-900 p-6' : 'h-full min-h-[600px]'}`}>
      {/* Header with Progress */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center">
            {isProcessing ? (
              <ArrowPathIcon className="w-5 h-5 text-white animate-spin" />
            ) : (
              <CheckCircleIcon className="w-5 h-5 text-white" />
            )}
          </div>
          <div>
            <h3 className="font-semibold">{fileName}</h3>
            <p className="text-sm text-surface-500">
              {isProcessing 
                ? `正在处理第 ${progress.currentPage} / ${progress.totalPages} 页...`
                : `已完成 ${progress.totalPages} 页处理`}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center bg-surface-100 dark:bg-surface-700 rounded-lg p-1">
            <button
              onClick={() => setViewMode('split')}
              className={`p-1.5 rounded transition-colors ${viewMode === 'split' ? 'bg-white dark:bg-surface-600 shadow-sm' : 'hover:bg-surface-200 dark:hover:bg-surface-600'}`}
              title="分栏视图"
            >
              <ArrowsPointingOutIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('content')}
              className={`p-1.5 rounded transition-colors ${viewMode === 'content' ? 'bg-white dark:bg-surface-600 shadow-sm' : 'hover:bg-surface-200 dark:hover:bg-surface-600'}`}
              title="仅讲解"
            >
              <Bars3BottomLeftIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('document')}
              className={`p-1.5 rounded transition-colors ${viewMode === 'document' ? 'bg-white dark:bg-surface-600 shadow-sm' : 'hover:bg-surface-200 dark:hover:bg-surface-600'}`}
              title="仅文档"
            >
              <DocumentIcon className="w-4 h-4" />
            </button>
          </div>

          {/* Fullscreen toggle */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700"
            title={isFullscreen ? '退出全屏' : '全屏'}
          >
            {isFullscreen ? (
              <ArrowsPointingInIcon className="w-5 h-5" />
            ) : (
              <ArrowsPointingOutIcon className="w-5 h-5" />
            )}
          </button>
          
          {isProcessing && (
            <button
              onClick={onCancel}
              className="btn-secondary text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
            >
              <StopIcon className="w-4 h-4 mr-1.5" />
              停止
            </button>
          )}
        </div>
      </div>
      
      {/* Progress Bar */}
      <div className="mb-4 flex-shrink-0">
        <div className="flex justify-between text-sm text-surface-500 mb-1">
          <span>处理进度</span>
          <span>{progressPercent}%</span>
        </div>
        <div className="h-2 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-blue-500 to-primary-500"
            initial={{ width: 0 }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>
      </div>
      
      {/* Main Content Area - Split View */}
      <div className="flex-1 overflow-hidden">
        {viewMode === 'split' ? (
          <PanelGroup orientation="horizontal" className="h-full">
            {/* Left: AI Content */}
            <Panel defaultSize={40} minSize={25} className="flex flex-col overflow-hidden">
              <div className="flex items-center gap-2 mb-2 flex-shrink-0">
                <Bars3BottomLeftIcon className="w-4 h-4 text-surface-400" />
                <span className="text-sm font-medium text-surface-600 dark:text-surface-400">AI 讲解</span>
              </div>
              <div className="flex-1 overflow-hidden">
                <ContentPanel />
              </div>
            </Panel>
            
            <PanelResizeHandle className="w-2 mx-1 bg-surface-200 dark:bg-surface-700 hover:bg-primary-400 dark:hover:bg-primary-500 rounded-full transition-colors cursor-col-resize" />
            
            {/* Right: Document Preview */}
            <Panel defaultSize={60} minSize={30} className="flex flex-col overflow-hidden">
              <div className="flex items-center gap-2 mb-2 flex-shrink-0">
                <DocumentIcon className="w-4 h-4 text-surface-400" />
                <span className="text-sm font-medium text-surface-600 dark:text-surface-400">原始文档</span>
              </div>
              <div className="flex-1 overflow-hidden">
                <DocumentViewer
                  fileUrl={documentFileUrl}
                  fileType={fileType}
                  currentPage={selectedPage || progress.currentPage || 1}
                  onPageChange={handlePageChange}
                  className="h-full"
                />
              </div>
            </Panel>
          </PanelGroup>
        ) : viewMode === 'content' ? (
          <div className="h-full flex flex-col overflow-hidden">
            <div className="flex items-center gap-2 mb-2 flex-shrink-0">
              <Bars3BottomLeftIcon className="w-4 h-4 text-surface-400" />
              <span className="text-sm font-medium text-surface-600 dark:text-surface-400">AI 讲解</span>
            </div>
            <div className="flex-1 overflow-hidden">
              <ContentPanel />
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col overflow-hidden">
            <div className="flex items-center gap-2 mb-2 flex-shrink-0">
              <DocumentIcon className="w-4 h-4 text-surface-400" />
              <span className="text-sm font-medium text-surface-600 dark:text-surface-400">原始文档</span>
            </div>
            <div className="flex-1 overflow-hidden">
              <DocumentViewer
                fileUrl={documentFileUrl}
                fileType={fileType}
                currentPage={selectedPage || progress.currentPage || 1}
                onPageChange={handlePageChange}
                className="h-full"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
