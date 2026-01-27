import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MagnifyingGlassPlusIcon,
  MagnifyingGlassMinusIcon,
  ArrowPathIcon,
  DocumentIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import * as pdfjsLib from 'pdfjs-dist';

// Set worker source from public folder (copied during build)
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

interface DocumentViewerProps {
  fileUrl: string;
  fileType: string;
  currentPage?: number;
  onPageChange?: (page: number) => void;
  className?: string;
}

export default function DocumentViewer({
  fileUrl,
  fileType,
  currentPage: externalPage,
  onPageChange,
  className = '',
}: DocumentViewerProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  // Download file with authentication
  const handleDownload = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(fileUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      
      if (!response.ok) throw new Error('Download failed');
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileUrl.split('/').pop() || 'document';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('[DocumentViewer] Download failed:', err);
    }
  };

  // Sync with external page control
  useEffect(() => {
    if (externalPage && externalPage !== currentPage && externalPage >= 1 && externalPage <= numPages) {
      setCurrentPage(externalPage);
    }
  }, [externalPage, numPages]);

  // Load PDF document
  useEffect(() => {
    if (fileType !== 'pdf') {
      setLoading(false);
      return;
    }

    const loadPdf = async () => {
      try {
        setLoading(true);
        setError(null);
        
        // Fetch PDF with authentication token
        const token = localStorage.getItem('token');
        const response = await fetch(fileUrl, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const arrayBuffer = await response.arrayBuffer();
        
        // Load PDF from array buffer
        const loadingTask = pdfjsLib.getDocument({
          data: arrayBuffer,
        });
        
        const pdf = await loadingTask.promise;
        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
        setCurrentPage(1);
        setLoading(false);
      } catch (err) {
        console.error('[DocumentViewer] Failed to load PDF:', err);
        setError('无法加载 PDF 文件');
        setLoading(false);
      }
    };

    loadPdf();

    return () => {
      // Cancel any ongoing render task
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      pdfDoc?.destroy();
    };
  }, [fileUrl, fileType]);

  // Render current page
  const renderPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current || !containerRef.current) return;
    if (isRendering) return; // Prevent concurrent renders

    // Cancel any ongoing render task
    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    setIsRendering(true);

    try {
      const page = await pdfDoc.getPage(currentPage);
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setIsRendering(false);
        return;
      }

      // Calculate scale to fit container width
      const containerWidth = containerRef.current.clientWidth - 32; // padding
      const viewport = page.getViewport({ scale: 1 });
      const fitScale = containerWidth / viewport.width;
      const actualScale = fitScale * scale;
      
      const scaledViewport = page.getViewport({ scale: actualScale });
      
      // Set canvas dimensions
      const outputScale = window.devicePixelRatio || 1;
      canvas.width = Math.floor(scaledViewport.width * outputScale);
      canvas.height = Math.floor(scaledViewport.height * outputScale);
      canvas.style.width = `${Math.floor(scaledViewport.width)}px`;
      canvas.style.height = `${Math.floor(scaledViewport.height)}px`;

      ctx.scale(outputScale, outputScale);

      // Render page
      const renderTask = page.render({
        canvasContext: ctx,
        viewport: scaledViewport,
        canvas,
      });
      
      renderTaskRef.current = renderTask;
      await renderTask.promise;
      renderTaskRef.current = null;
    } catch (err: unknown) {
      // Ignore cancellation errors
      if (err instanceof Error && err.message?.includes('Rendering cancelled')) {
        return;
      }
      console.error('[DocumentViewer] Failed to render page:', err);
    } finally {
      setIsRendering(false);
    }
  }, [pdfDoc, currentPage, scale, isRendering]);

  useEffect(() => {
    renderPage();
  }, [pdfDoc, currentPage, scale]); // Don't include renderPage to avoid loops

  // Handle window resize with debounce
  useEffect(() => {
    let resizeTimeout: ReturnType<typeof setTimeout> | null = null;
    
    const handleResize = () => {
      if (resizeTimeout) clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        renderPage();
      }, 200);
    };
    
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (resizeTimeout) clearTimeout(resizeTimeout);
    };
  }, [renderPage]);

  const goToPage = (page: number) => {
    if (page >= 1 && page <= numPages) {
      setCurrentPage(page);
      onPageChange?.(page);
    }
  };

  const zoomIn = () => setScale(s => Math.min(s + 0.25, 3));
  const zoomOut = () => setScale(s => Math.max(s - 0.25, 0.5));
  const resetZoom = () => setScale(1);

  // Non-PDF file types
  if (fileType !== 'pdf') {
    return (
      <div className={`flex flex-col items-center justify-center h-full bg-surface-50 dark:bg-surface-900 rounded-xl ${className}`}>
        <DocumentIcon className="w-16 h-16 text-surface-400 mb-4" />
        <p className="text-surface-500 text-center mb-2">
          {fileType.toUpperCase()} 文件预览
        </p>
        <p className="text-sm text-surface-400 text-center">
          暂不支持在线预览此格式
        </p>
        <button
          onClick={handleDownload}
          className="mt-4 btn-secondary"
        >
          下载文件
        </button>
      </div>
    );
  }

  // Loading state
  if (loading) {
    return (
      <div className={`flex flex-col items-center justify-center h-full bg-surface-50 dark:bg-surface-900 rounded-xl ${className}`}>
        <ArrowPathIcon className="w-8 h-8 text-primary-500 animate-spin mb-4" />
        <p className="text-surface-500">加载文档中...</p>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className={`flex flex-col items-center justify-center h-full bg-surface-50 dark:bg-surface-900 rounded-xl ${className}`}>
        <ExclamationTriangleIcon className="w-12 h-12 text-red-500 mb-4" />
        <p className="text-red-500 mb-2">{error}</p>
        <button
          onClick={handleDownload}
          className="btn-secondary"
        >
          下载文件
        </button>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full bg-surface-50 dark:bg-surface-900 rounded-xl overflow-hidden ${className}`}>
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 bg-white dark:bg-surface-800 border-b border-surface-200 dark:border-surface-700">
        {/* Page navigation */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          
          <span className="text-sm font-medium min-w-[80px] text-center">
            {currentPage} / {numPages}
          </span>
          
          <button
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage >= numPages}
            className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={zoomOut}
            disabled={scale <= 0.5}
            className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 disabled:opacity-50 disabled:cursor-not-allowed"
            title="缩小"
          >
            <MagnifyingGlassMinusIcon className="w-5 h-5" />
          </button>
          
          <button
            onClick={resetZoom}
            className="px-2 py-1 text-sm rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700"
          >
            {Math.round(scale * 100)}%
          </button>
          
          <button
            onClick={zoomIn}
            disabled={scale >= 3}
            className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 disabled:opacity-50 disabled:cursor-not-allowed"
            title="放大"
          >
            <MagnifyingGlassPlusIcon className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Canvas container */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-4 flex justify-center"
      >
        <motion.canvas
          ref={canvasRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="shadow-lg rounded-lg"
        />
      </div>

      {/* Page thumbnails (optional - for quick navigation) */}
      <div className="px-4 py-2 bg-white dark:bg-surface-800 border-t border-surface-200 dark:border-surface-700 overflow-x-auto">
        <div className="flex gap-2">
          {Array.from({ length: Math.min(numPages, 10) }, (_, i) => i + 1).map(page => (
            <button
              key={page}
              onClick={() => goToPage(page)}
              className={`
                flex-shrink-0 w-8 h-8 rounded text-xs font-medium transition-colors
                ${page === currentPage
                  ? 'bg-primary-500 text-white'
                  : 'bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600'
                }
              `}
            >
              {page}
            </button>
          ))}
          {numPages > 10 && (
            <span className="flex-shrink-0 px-2 text-sm text-surface-400 self-center">
              ...共 {numPages} 页
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
