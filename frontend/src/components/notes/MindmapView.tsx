import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Transformer } from 'markmap-lib';
import { Markmap } from 'markmap-view';
import {
  MinusIcon,
  PlusIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
  ViewfinderCircleIcon,
  PencilIcon,
  CheckIcon,
  XMarkIcon,
  DocumentTextIcon,
  CodeBracketIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';

// Custom brain/mindmap icon
const BrainIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z"/>
    <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z"/>
  </svg>
);

interface Props {
  markdown: string;
  title?: string;
  editable?: boolean;
  onSave?: (markdown: string) => void;
  isStreaming?: boolean;  // Whether streaming is active
}

interface ParsedNode {
  level: number;
  text: string;
  lineIndex: number;
  prefix: string;
}

interface ContextMenu {
  x: number;
  y: number;
  nodeIndex: number;
}

interface EditingNode {
  nodeIndex: number;
  text: string;
  rect: DOMRect;
}

export const MindmapView: React.FC<Props> = ({ markdown, title, editable = false, onSave, isStreaming = false }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const markmapRef = useRef<Markmap | null>(null);
  const transformerRef = useRef<Transformer | null>(null);
  const prevMarkdownRef = useRef<string>('');
  const streamingInitializedRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSourceMode, setIsSourceMode] = useState(false); // Markdown source editor mode
  const [currentMarkdown, setCurrentMarkdown] = useState(markdown);
  const [hasChanges, setHasChanges] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const [editingNode, setEditingNode] = useState<EditingNode | null>(null);
  const [parsedNodes, setParsedNodes] = useState<ParsedNode[]>([]);
  const [streamingLines, setStreamingLines] = useState<number>(0);

  // Parse markdown to node structure
  const parseMarkdown = useCallback((md: string): ParsedNode[] => {
    const lines = md.split('\n');
    const nodes: ParsedNode[] = [];
    
    lines.forEach((line, index) => {
      const headerMatch = line.match(/^(#{1,6})\s+(.+)$/);
      const listMatch = line.match(/^(\s*-\s+)(.+)$/);
      
      if (headerMatch) {
        nodes.push({
          level: headerMatch[1].length,
          text: headerMatch[2],
          lineIndex: index,
          prefix: headerMatch[1] + ' ',
        });
      } else if (listMatch) {
        const indent = listMatch[1].length - 2; // Remove "- " length
        nodes.push({
          level: 7 + Math.floor(indent / 2),
          text: listMatch[2],
          lineIndex: index,
          prefix: listMatch[1],
        });
      }
    });
    
    return nodes;
  }, []);

  // Update a specific line in markdown
  const updateLine = useCallback((lineIndex: number, newText: string, prefix: string) => {
    const lines = currentMarkdown.split('\n');
    lines[lineIndex] = prefix + newText;
    const newMarkdown = lines.join('\n');
    setCurrentMarkdown(newMarkdown);
    setHasChanges(true);
  }, [currentMarkdown]);

  // Delete a line from markdown
  const deleteLine = useCallback((lineIndex: number) => {
    const lines = currentMarkdown.split('\n');
    lines.splice(lineIndex, 1);
    const newMarkdown = lines.join('\n');
    setCurrentMarkdown(newMarkdown);
    setHasChanges(true);
  }, [currentMarkdown]);

  // Add a new node after a specific line
  const addNodeAfter = useCallback((lineIndex: number, _level: number, isChild: boolean) => {
    const lines = currentMarkdown.split('\n');
    const currentLine = lines[lineIndex];
    
    let newPrefix: string;
    if (isChild) {
      // Add as child - increase level
      const headerMatch = currentLine.match(/^(#{1,6})/);
      if (headerMatch && headerMatch[1].length < 6) {
        newPrefix = '#'.repeat(headerMatch[1].length + 1) + ' ';
      } else {
        // Use list item for deeper levels
        newPrefix = '- ';
      }
    } else {
      // Add as sibling - same level
      const headerMatch = currentLine.match(/^(#{1,6}\s+)/);
      const listMatch = currentLine.match(/^(\s*-\s+)/);
      newPrefix = headerMatch?.[1] || listMatch?.[1] || '- ';
    }
    
    lines.splice(lineIndex + 1, 0, newPrefix + '新节点');
    const newMarkdown = lines.join('\n');
    setCurrentMarkdown(newMarkdown);
    setHasChanges(true);
  }, [currentMarkdown]);

  // Parse nodes when markdown changes
  useEffect(() => {
    setParsedNodes(parseMarkdown(currentMarkdown));
  }, [currentMarkdown, parseMarkdown]);

  // Check if markdown has enough content to render
  const hasValidContent = useCallback((md: string): boolean => {
    if (!md || md.trim().length < 3) return false;
    // Check if it has at least one valid heading or list item
    return /^#+\s+.+/m.test(md) || /^\s*-\s+.+/m.test(md);
  }, []);

  // Initialize or update mindmap for streaming
  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return;

    // For streaming mode, use incremental updates
    if (isStreaming) {
      // Wait until we have valid content to start rendering
      if (!hasValidContent(currentMarkdown)) {
        return;
      }
      
      // Initialize transformer if needed
      if (!transformerRef.current) {
        transformerRef.current = new Transformer();
      }

      const transformer = transformerRef.current;
      const container = containerRef.current;
      const rect = container.getBoundingClientRect();
      
      // Ensure valid dimensions
      const width = Math.max(rect.width || 600, 300);
      const height = Math.max(rect.height || 400, 300);
      
      // Skip if dimensions are invalid
      if (isNaN(width) || isNaN(height) || width <= 0 || height <= 0) {
        console.warn('[MindmapView] Invalid container dimensions, skipping render');
        return;
      }

      // Initialize markmap on first streaming render
      if (!markmapRef.current || !streamingInitializedRef.current) {
        svgRef.current.setAttribute('width', String(width));
        svgRef.current.setAttribute('height', String(height));
        svgRef.current.style.width = `${width}px`;
        svgRef.current.style.height = `${height}px`;
        svgRef.current.innerHTML = '';

        try {
          const { root } = transformer.transform(currentMarkdown);
          
          // Validate root before creating markmap
          if (!root || !root.content) {
            console.warn('[MindmapView] Invalid root data, skipping initialization');
            return;
          }
          
          markmapRef.current = Markmap.create(svgRef.current, {
            autoFit: false, // Disable autoFit to prevent NaN issues
            duration: 300, // Faster animation for streaming
            maxWidth: 300,
            paddingX: 20,
            initialExpandLevel: 10, // Expand all nodes by default
          }, root);
          
          // Manual fit after creation with delay
          setTimeout(() => {
            try {
              if (markmapRef.current && svgRef.current) {
                const svgRect = svgRef.current.getBoundingClientRect();
                if (svgRect.width > 0 && svgRect.height > 0) {
                  markmapRef.current.fit();
                }
              }
            } catch (e) {
              console.warn('[MindmapView] fit() error during init:', e);
            }
          }, 100);
          
          streamingInitializedRef.current = true;
          prevMarkdownRef.current = currentMarkdown;
          
          // Add typewriter CSS class
          svgRef.current.classList.add('streaming-mindmap');
        } catch (error) {
          console.error('[MindmapView] 流式初始化失败:', error);
        }
      } else {
        // Incremental update - only if markdown changed
        if (currentMarkdown !== prevMarkdownRef.current) {
          try {
            const { root } = transformer.transform(currentMarkdown);
            
            // Validate root before updating
            if (!root || !root.content) {
              return;
            }
            
            // Use setData for incremental updates without destroying
            markmapRef.current.setData(root);
            
            // Count lines for progress indicator
            const lines = currentMarkdown.split('\n').filter(l => l.trim()).length;
            setStreamingLines(lines);
            
            prevMarkdownRef.current = currentMarkdown;
            
            // Mark new nodes for animation
            setTimeout(() => {
              const allNodes = svgRef.current?.querySelectorAll('.markmap-node');
              allNodes?.forEach((node) => {
                if (!node.classList.contains('animated')) {
                  node.classList.add('new-node', 'animated');
                  // Remove animation class after it plays
                  setTimeout(() => node.classList.remove('new-node'), 500);
                }
              });
            }, 50);
          } catch (error) {
            console.error('[MindmapView] 流式更新失败:', error);
          }
        }
      }
      return;
    }
    
    // Non-streaming mode: full re-render
    streamingInitializedRef.current = false;
    
    // Non-streaming mode needs valid content
    if (!hasValidContent(currentMarkdown)) return;
    
    // Delay rendering to ensure container is properly laid out
    const initTimer = setTimeout(() => {
      if (!svgRef.current || !containerRef.current) return;

      const container = containerRef.current;
      const rect = container.getBoundingClientRect();
      
      // Ensure container has dimensions
      const width = Math.max(rect.width, 300);
      const height = Math.max(rect.height, 400);

      // Set explicit SVG dimensions to avoid relative length issues
      svgRef.current.setAttribute('width', String(width));
      svgRef.current.setAttribute('height', String(height));
      svgRef.current.style.width = `${width}px`;
      svgRef.current.style.height = `${height}px`;
      svgRef.current.innerHTML = '';
      svgRef.current.classList.remove('streaming-mindmap');

      try {
        const transformer = new Transformer();
        const { root } = transformer.transform(currentMarkdown);

        markmapRef.current = Markmap.create(svgRef.current, {
          autoFit: true,
          duration: 500,
          maxWidth: 300,
          paddingX: 20,
          initialExpandLevel: 10, // Expand all nodes by default
        }, root);

      // Add click handlers for editing in edit mode
      if (isEditMode && editable && !isSourceMode) {
        setTimeout(() => {
          const nodes = svgRef.current?.querySelectorAll('.markmap-node');
          nodes?.forEach((node) => {
            const foreignObject = node.querySelector('foreignObject');
            const textElement = foreignObject?.querySelector('div') || node.querySelector('text');
            
            if (textElement) {
              (textElement as HTMLElement).style.cursor = 'pointer';
              
              // Get the actual text content from the node
              const nodeText = textElement.textContent?.trim() || '';
              
              // Find matching parsed node by text content
              const findMatchingNode = () => {
                return parsedNodes.findIndex(n => n.text.trim() === nodeText);
              };
              
              // Double-click to edit
              textElement.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                e.preventDefault();
                
                const matchIndex = findMatchingNode();
                if (matchIndex !== -1) {
                  const rect = (textElement as Element).getBoundingClientRect();
                  setEditingNode({
                    nodeIndex: matchIndex,
                    text: parsedNodes[matchIndex].text,
                    rect,
                  });
                }
              });
              
              // Right-click for context menu
              textElement.addEventListener('contextmenu', (e) => {
                e.stopPropagation();
                e.preventDefault();
                
                const matchIndex = findMatchingNode();
                if (matchIndex !== -1) {
                  setContextMenu({
                    x: (e as MouseEvent).clientX,
                    y: (e as MouseEvent).clientY,
                    nodeIndex: matchIndex,
                  });
                }
              });
            }
          });
        }, 600);
      }

      } catch (error) {
        console.error('[MindmapView] 渲染失败:', error);
      }
    }, 50); // Small delay to ensure DOM is ready

    return () => {
      clearTimeout(initTimer);
      if (!isStreaming && markmapRef.current) {
        markmapRef.current.destroy();
        markmapRef.current = null;
      }
    };
  }, [currentMarkdown, isEditMode, editable, isSourceMode, parsedNodes, isStreaming]);
  
  // Reset streaming state when streaming ends
  useEffect(() => {
    if (!isStreaming && streamingInitializedRef.current) {
      streamingInitializedRef.current = false;
      prevMarkdownRef.current = '';
      setStreamingLines(0);
    }
  }, [isStreaming]);

  // Update when markdown prop changes
  useEffect(() => {
    if (!isEditMode) {
      setCurrentMarkdown(markdown);
      setHasChanges(false);
    }
  }, [markdown, isEditMode]);

  // Close context menu on click outside
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  // Handle container resize
  useEffect(() => {
    if (!containerRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        // Only update if dimensions are valid numbers and non-zero
        if (svgRef.current && width > 0 && height > 0 && !isNaN(width) && !isNaN(height)) {
          svgRef.current.setAttribute('width', String(Math.floor(width)));
          svgRef.current.setAttribute('height', String(Math.floor(height)));
          // Refit markmap after resize, with safety check
          setTimeout(() => {
            try {
              if (markmapRef.current && svgRef.current) {
                const rect = svgRef.current.getBoundingClientRect();
                // Only call fit if SVG has valid dimensions
                if (rect.width > 0 && rect.height > 0) {
                  markmapRef.current.fit();
                }
              }
            } catch (e) {
              console.warn('[MindmapView] fit() error:', e);
            }
          }, 50);
        }
      }
    });

    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  const handleFit = () => {
    try {
      if (markmapRef.current && svgRef.current) {
        const rect = svgRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          markmapRef.current.fit();
        }
      }
    } catch (e) {
      console.warn('[MindmapView] fit() error:', e);
    }
  };

  const handleZoomIn = () => {
    markmapRef.current?.rescale(1.25);
  };

  const handleZoomOut = () => {
    markmapRef.current?.rescale(0.8);
  };

  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
    setTimeout(() => {
      try {
        if (markmapRef.current && svgRef.current) {
          const rect = svgRef.current.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            markmapRef.current.fit();
          }
        }
      } catch (e) {
        console.warn('[MindmapView] fit() error:', e);
      }
    }, 100);
  };

  const toggleEditMode = () => {
    setIsEditMode(!isEditMode);
    setIsSourceMode(false);
    setContextMenu(null);
    setEditingNode(null);
  };

  const toggleSourceMode = () => {
    setIsSourceMode(!isSourceMode);
    setContextMenu(null);
    setEditingNode(null);
  };

  const handleSaveChanges = () => {
    if (onSave && hasChanges) {
      onSave(currentMarkdown);
      setHasChanges(false);
      setIsEditMode(false);
      setIsSourceMode(false);
    }
  };

  const handleCancelChanges = () => {
    setCurrentMarkdown(markdown);
    setHasChanges(false);
    setIsEditMode(false);
    setIsSourceMode(false);
    setContextMenu(null);
    setEditingNode(null);
  };

  const handleMarkdownChange = (newMarkdown: string) => {
    setCurrentMarkdown(newMarkdown);
    setHasChanges(newMarkdown !== markdown);
  };

  const handleNodeTextSave = (newText: string) => {
    if (editingNode && parsedNodes[editingNode.nodeIndex]) {
      const node = parsedNodes[editingNode.nodeIndex];
      updateLine(node.lineIndex, newText, node.prefix);
    }
    setEditingNode(null);
  };

  const handleAddChild = () => {
    if (contextMenu && parsedNodes[contextMenu.nodeIndex]) {
      const node = parsedNodes[contextMenu.nodeIndex];
      addNodeAfter(node.lineIndex, node.level, true);
    }
    setContextMenu(null);
  };

  const handleAddSibling = () => {
    if (contextMenu && parsedNodes[contextMenu.nodeIndex]) {
      const node = parsedNodes[contextMenu.nodeIndex];
      addNodeAfter(node.lineIndex, node.level, false);
    }
    setContextMenu(null);
  };

  const handleDeleteNode = () => {
    if (contextMenu && parsedNodes[contextMenu.nodeIndex]) {
      const node = parsedNodes[contextMenu.nodeIndex];
      deleteLine(node.lineIndex);
    }
    setContextMenu(null);
  };

  return (
    <div 
      className={`flex flex-col ${
        isFullscreen 
          ? 'fixed inset-0 z-[2000] bg-white dark:bg-surface-900' 
          : 'h-full min-h-[500px] bg-surface-50 dark:bg-surface-800 rounded-xl overflow-hidden'
      }`}
    >
      {/* Streaming CSS styles */}
      <style>{`
        .streaming-mindmap .markmap-node.new-node {
          animation: nodeAppear 0.4s ease-out;
        }
        
        .streaming-mindmap .markmap-node.new-node .markmap-foreign {
          animation: typewriter 0.5s steps(20, end);
          overflow: hidden;
        }
        
        @keyframes nodeAppear {
          from {
            opacity: 0;
            transform: scale(0.8);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
        
        @keyframes typewriter {
          from {
            max-width: 0;
          }
          to {
            max-width: 300px;
          }
        }
        
        .streaming-indicator {
          animation: pulse 1.5s ease-in-out infinite;
        }
        
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
      
      {/* 工具栏 */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 flex-shrink-0">
        <div className="flex items-center gap-2">
          <BrainIcon />
          <span className="font-semibold text-surface-800 dark:text-surface-200">
            {title || '思维导图'}
          </span>
          {isStreaming && (
            <span className="streaming-indicator text-xs px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-primary-500 animate-pulse"></span>
              生成中... ({streamingLines} 行)
            </span>
          )}
          {hasChanges && !isStreaming && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
              未保存
            </span>
          )}
        </div>
        <div className="flex gap-1.5">
          {editable && (
            <>
              {isEditMode ? (
                <>
                  <button
                    onClick={toggleSourceMode}
                    className={`flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg transition-colors ${
                      isSourceMode 
                        ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' 
                        : 'bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600'
                    }`}
                    title="源码编辑模式"
                  >
                    <CodeBracketIcon className="w-4 h-4" />
                    {isSourceMode ? '图形' : '源码'}
                  </button>
                  <button
                    onClick={handleCancelChanges}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
                  >
                    <XMarkIcon className="w-4 h-4" />
                    取消
                  </button>
                  <button
                    onClick={handleSaveChanges}
                    disabled={!hasChanges}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg bg-primary-500 text-white hover:bg-primary-600 transition-colors disabled:opacity-50"
                  >
                    <CheckIcon className="w-4 h-4" />
                    保存
                  </button>
                </>
              ) : (
                <button
                  onClick={toggleEditMode}
                  className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
                >
                  <PencilIcon className="w-4 h-4" />
                  编辑
                </button>
              )}
              <div className="w-px h-6 bg-surface-200 dark:bg-surface-600 mx-1" />
            </>
          )}
          <button
            onClick={handleZoomOut}
            className="p-1.5 rounded-lg bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
            title="缩小"
          >
            <MinusIcon className="w-4 h-4" />
          </button>
          <button
            onClick={handleFit}
            className="p-1.5 rounded-lg bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
            title="适应窗口"
          >
            <ViewfinderCircleIcon className="w-4 h-4" />
          </button>
          <button
            onClick={handleZoomIn}
            className="p-1.5 rounded-lg bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
            title="放大"
          >
            <PlusIcon className="w-4 h-4" />
          </button>
          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
            title={isFullscreen ? '退出全屏' : '全屏'}
          >
            {isFullscreen ? (
              <ArrowsPointingInIcon className="w-4 h-4" />
            ) : (
              <ArrowsPointingOutIcon className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* 编辑模式提示 */}
      {isEditMode && editable && !isSourceMode && (
        <div className="px-4 py-2 bg-primary-50 dark:bg-primary-900/20 border-b border-primary-100 dark:border-primary-800 text-sm text-primary-700 dark:text-primary-300 flex-shrink-0">
          💡 双击节点编辑文字，右键点击节点可添加/删除
        </div>
      )}

      {/* 主内容区 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 源码编辑器面板 */}
        {isEditMode && editable && isSourceMode && (
          <div className="w-1/2 flex flex-col border-r border-surface-200 dark:border-surface-700">
            <div className="px-4 py-2 bg-surface-100 dark:bg-surface-700/50 text-sm text-surface-600 dark:text-surface-400 flex items-center gap-2 border-b border-surface-200 dark:border-surface-700">
              <DocumentTextIcon className="w-4 h-4" />
              Markdown 源码
            </div>
            <div className="flex-1 overflow-hidden">
              <textarea
                value={currentMarkdown}
                onChange={(e) => handleMarkdownChange(e.target.value)}
                className="w-full h-full p-4 resize-none font-mono text-sm bg-white dark:bg-surface-900 focus:outline-none leading-relaxed"
                placeholder="输入 Markdown 内容...

使用以下格式:
# 主标题
## 一级分类
### 二级分类
#### 知识点标题
- 详细内容"
                spellCheck={false}
              />
            </div>
            <div className="px-4 py-2 bg-surface-50 dark:bg-surface-800 text-xs text-surface-500 border-t border-surface-200 dark:border-surface-700">
              提示: 使用 # 创建标题层级，使用 - 创建列表项
            </div>
          </div>
        )}

        {/* 思维导图视图 */}
        <div 
          className={`${isEditMode && editable && isSourceMode ? 'w-1/2' : 'w-full'} flex flex-col`}
        >
          {isEditMode && editable && isSourceMode && (
            <div className="px-4 py-2 bg-surface-100 dark:bg-surface-700/50 text-sm text-surface-600 dark:text-surface-400 flex items-center gap-2 border-b border-surface-200 dark:border-surface-700">
              <BrainIcon />
              实时预览
            </div>
          )}
          <div 
            ref={containerRef}
            className="flex-1 relative overflow-hidden bg-white dark:bg-surface-900" 
            style={{ minHeight: '400px' }}
          >
            <svg
              ref={svgRef}
              className="block"
              style={{ width: '100%', height: '100%', minHeight: '400px' }}
            />
          </div>
        </div>
      </div>

      {/* 右键菜单 */}
      {contextMenu && (
        <div 
          className="fixed z-[3000] bg-white dark:bg-surface-800 rounded-xl shadow-xl border border-surface-200 dark:border-surface-700 py-2 min-w-[160px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={handleAddChild}
            className="w-full px-4 py-2 text-left text-sm hover:bg-surface-100 dark:hover:bg-surface-700 flex items-center gap-2"
          >
            <PlusIcon className="w-4 h-4 text-primary-500" />
            添加子节点
          </button>
          <button
            onClick={handleAddSibling}
            className="w-full px-4 py-2 text-left text-sm hover:bg-surface-100 dark:hover:bg-surface-700 flex items-center gap-2"
          >
            <PlusIcon className="w-4 h-4 text-emerald-500" />
            添加同级节点
          </button>
          <div className="h-px bg-surface-200 dark:bg-surface-700 my-1" />
          <button
            onClick={handleDeleteNode}
            className="w-full px-4 py-2 text-left text-sm hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 flex items-center gap-2"
          >
            <TrashIcon className="w-4 h-4" />
            删除节点
          </button>
        </div>
      )}

      {/* 节点编辑弹窗 */}
      {editingNode && (
        <div 
          className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/30"
          onClick={() => setEditingNode(null)}
        >
          <div 
            className="bg-white dark:bg-surface-800 rounded-xl shadow-2xl p-5 w-96"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-sm font-semibold mb-3 text-surface-700 dark:text-surface-300 flex items-center gap-2">
              <PencilIcon className="w-4 h-4 text-primary-500" />
              编辑节点
            </h4>
            <input
              type="text"
              defaultValue={editingNode.text}
              className="w-full px-4 py-3 rounded-lg border border-surface-300 dark:border-surface-600 bg-white dark:bg-surface-900 focus:outline-none focus:ring-2 focus:ring-primary-500 text-base"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleNodeTextSave((e.target as HTMLInputElement).value);
                } else if (e.key === 'Escape') {
                  setEditingNode(null);
                }
              }}
            />
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => setEditingNode(null)}
                className="px-4 py-2 text-sm rounded-lg bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600"
              >
                取消
              </button>
              <button
                onClick={() => {
                  const input = document.querySelector('.fixed input[type="text"]') as HTMLInputElement;
                  if (input) handleNodeTextSave(input.value);
                }}
                className="px-4 py-2 text-sm rounded-lg bg-primary-500 text-white hover:bg-primary-600"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MindmapView;
