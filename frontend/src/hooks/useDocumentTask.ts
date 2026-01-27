import { useState, useCallback, useRef, useEffect } from 'react';

interface PageContent {
  pageNumber: number;
  content: string;
  isComplete: boolean;
}

interface WSMessage {
  type: string;
  taskId?: string;
  currentPage?: number;
  totalPages?: number;
  status?: string;
  pageNumber?: number;
  chunk?: string;
  content?: string;
  conversationId?: string;
  error?: string;
}

interface UseDocumentTaskReturn {
  progress: {
    currentPage: number;
    totalPages: number;
  };
  content: string;
  status: string;
  pageContents: PageContent[];
  conversationId: string | null;
  error: string | null;
  connect: (taskId: string, token: string) => void;
  disconnect: () => void;
  isConnected: boolean;
}

// Derive WebSocket URL from current location
function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function useDocumentTask(): UseDocumentTaskReturn {
  const [progress, setProgress] = useState({ currentPage: 0, totalPages: 0 });
  const [content, setContent] = useState('');
  const [status, setStatus] = useState('idle');
  const [pageContents, setPageContents] = useState<PageContent[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  
  const wsRef = useRef<WebSocket | null>(null);
  const currentPageContentRef = useRef('');
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const statusRef = useRef(status);
  
  // Keep statusRef in sync with status
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const cleanup = useCallback(() => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const connect = useCallback((taskId: string, token: string) => {
    // Clean up any existing connection
    cleanup();
    
    // Reset state
    setProgress({ currentPage: 0, totalPages: 0 });
    setContent('');
    setStatus('connecting');
    setPageContents([]);
    setConversationId(null);
    setError(null);
    currentPageContentRef.current = '';
    
    const wsUrl = `${getWebSocketUrl()}?token=${encodeURIComponent(token)}&taskId=${encodeURIComponent(taskId)}`;
    
    console.log('[useDocumentTask] Connecting to WebSocket:', wsUrl.replace(token, '***'));
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    
    ws.onopen = () => {
      console.log('[useDocumentTask] WebSocket connected');
      setIsConnected(true);
      setStatus('connected');
      
      // Send subscription message (redundant but ensures subscription)
      ws.send(JSON.stringify({ type: 'subscribe', taskId }));
      
      // Start ping interval to keep connection alive
      pingIntervalRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 30000); // Ping every 30 seconds
    };
    
    ws.onmessage = (event) => {
      try {
        const data: WSMessage = JSON.parse(event.data);
        
        switch (data.type) {
          case 'connected':
          case 'subscribed':
            console.log('[useDocumentTask] Subscription confirmed');
            break;
            
          case 'status':
            if (data.status) {
              setStatus(data.status);
            }
            break;
            
          case 'progress':
            if (data.currentPage !== undefined) {
              setProgress({
                currentPage: data.currentPage,
                totalPages: data.totalPages || 0,
              });
            }
            break;
            
          case 'page_start':
            // New page starting
            if (data.pageNumber !== undefined) {
              const pageNum = data.pageNumber;
              currentPageContentRef.current = '';
              setPageContents(prev => {
                const existing = prev.find(p => p.pageNumber === pageNum);
                if (existing) {
                  return prev.map(p => 
                    p.pageNumber === pageNum 
                      ? { ...p, content: '', isComplete: false }
                      : p
                  );
                }
                return [...prev, {
                  pageNumber: pageNum,
                  content: '',
                  isComplete: false,
                }];
              });
            }
            break;
            
          case 'content':
            // Streaming content chunk
            if (data.chunk) {
              currentPageContentRef.current += data.chunk;
              setContent(prev => prev + data.chunk);
              
              if (data.pageNumber !== undefined) {
                setPageContents(prev => prev.map(p => 
                  p.pageNumber === data.pageNumber
                    ? { ...p, content: p.content + data.chunk }
                    : p
                ));
              }
            }
            break;
            
          case 'page_complete':
            // Page finished
            if (data.pageNumber !== undefined) {
              setPageContents(prev => prev.map(p => 
                p.pageNumber === data.pageNumber
                  ? { ...p, content: data.content || p.content, isComplete: true }
                  : p
              ));
              
              // Add separator for next page
              setContent(prev => prev + '\n\n---\n\n');
            }
            break;
            
          case 'done':
            console.log('[useDocumentTask] Task completed');
            setStatus('completed');
            if (data.conversationId) {
              setConversationId(data.conversationId);
            }
            break;
            
          case 'error':
            console.error('[useDocumentTask] Error:', data.error);
            setStatus('failed');
            setError(data.error || 'Unknown error');
            break;
            
          case 'cancelled':
            console.log('[useDocumentTask] Task cancelled');
            setStatus('cancelled');
            break;
            
          case 'pong':
            // Heartbeat response, ignore
            break;
            
          default:
            console.log('[useDocumentTask] Unknown message type:', data.type);
        }
      } catch (err) {
        console.error('[useDocumentTask] Failed to parse message:', err);
      }
    };
    
    ws.onerror = (event) => {
      console.error('[useDocumentTask] WebSocket error:', event);
      setError('WebSocket connection error');
    };
    
    ws.onclose = (event) => {
      console.log('[useDocumentTask] WebSocket closed:', event.code, event.reason, 'current status:', statusRef.current);
      setIsConnected(false);
      
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      
      // Check terminal states using ref for latest value
      const currentStatus = statusRef.current;
      const isTerminalState = ['completed', 'failed', 'cancelled', 'error'].includes(currentStatus);
      
      // Only attempt reconnect if not intentionally closed and task not in terminal state
      if (event.code !== 1000 && !isTerminalState) {
        console.log('[useDocumentTask] Attempting to reconnect in 3 seconds...');
        reconnectTimeoutRef.current = setTimeout(() => {
          if (wsRef.current === ws) {
            connect(taskId, token);
          }
        }, 3000);
      } else {
        console.log('[useDocumentTask] Not reconnecting, terminal state:', currentStatus);
      }
    };
  }, [cleanup]);

  const disconnect = useCallback(() => {
    console.log('[useDocumentTask] Disconnecting');
    cleanup();
    setStatus('idle');
  }, [cleanup]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    progress,
    content,
    status,
    pageContents,
    conversationId,
    error,
    connect,
    disconnect,
    isConnected,
  };
}
