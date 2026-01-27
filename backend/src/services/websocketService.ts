/**
 * WebSocket Service
 * 
 * Handles WebSocket connections for real-time task progress updates
 */

import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import { verifyToken } from '../utils/jwt.js';

// ============================================================
// Types
// ============================================================

interface TaskConnection {
  ws: WebSocket;
  userId: string;
  taskId: string;
}

interface WSMessage {
  type: string;
  [key: string]: any;
}

// ============================================================
// WebSocket Service Class
// ============================================================

class WebSocketService {
  private wss: WebSocketServer | null = null;
  private taskConnections: Map<string, Set<TaskConnection>> = new Map();
  private userConnections: Map<string, Set<WebSocket>> = new Map();
  
  /**
   * Initialize WebSocket server
   */
  initialize(server: Server): void {
    this.wss = new WebSocketServer({ 
      server,
      path: '/ws',
    });
    
    this.wss.on('connection', (ws, req) => {
      console.log('[WebSocket] New connection');
      
      // Parse query parameters from URL
      const url = new URL(req.url || '', `http://${req.headers.host}`);
      const token = url.searchParams.get('token');
      const taskId = url.searchParams.get('taskId');
      
      if (!token) {
        console.log('[WebSocket] No token provided, closing connection');
        ws.close(1008, 'Authentication required');
        return;
      }
      
      // Verify token
      const payload = verifyToken(token);
      if (!payload || !payload.sub) {
        console.log('[WebSocket] Invalid token, closing connection');
        ws.close(1008, 'Invalid token');
        return;
      }
      
      const userId = payload.sub;
      console.log(`[WebSocket] Authenticated user: ${userId}, taskId: ${taskId}`);
      
      // Add to user connections
      if (!this.userConnections.has(userId)) {
        this.userConnections.set(userId, new Set());
      }
      this.userConnections.get(userId)!.add(ws);
      
      // If taskId provided, subscribe to task updates
      if (taskId) {
        this.subscribeToTask(ws, userId, taskId);
      }
      
      // Handle incoming messages
      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString()) as WSMessage;
          this.handleMessage(ws, userId, message);
        } catch (err) {
          console.error('[WebSocket] Failed to parse message:', err);
        }
      });
      
      // Handle disconnection
      ws.on('close', () => {
        console.log(`[WebSocket] Connection closed for user: ${userId}`);
        this.removeConnection(ws, userId);
      });
      
      // Handle errors
      ws.on('error', (err) => {
        console.error('[WebSocket] Connection error:', err);
        this.removeConnection(ws, userId);
      });
      
      // Send welcome message
      ws.send(JSON.stringify({
        type: 'connected',
        message: 'WebSocket connected',
        taskId,
      }));
    });
    
    console.log('[WebSocket] Server initialized');
  }
  
  /**
   * Handle incoming WebSocket messages
   */
  private handleMessage(ws: WebSocket, userId: string, message: WSMessage): void {
    switch (message.type) {
      case 'subscribe':
        if (message.taskId) {
          this.subscribeToTask(ws, userId, message.taskId);
          ws.send(JSON.stringify({
            type: 'subscribed',
            taskId: message.taskId,
          }));
        }
        break;
        
      case 'unsubscribe':
        if (message.taskId) {
          this.unsubscribeFromTask(ws, userId, message.taskId);
          ws.send(JSON.stringify({
            type: 'unsubscribed',
            taskId: message.taskId,
          }));
        }
        break;
        
      case 'ping':
        ws.send(JSON.stringify({ type: 'pong' }));
        break;
        
      default:
        console.log(`[WebSocket] Unknown message type: ${message.type}`);
    }
  }
  
  /**
   * Subscribe a connection to task updates
   */
  private async subscribeToTask(ws: WebSocket, userId: string, taskId: string): Promise<void> {
    if (!this.taskConnections.has(taskId)) {
      this.taskConnections.set(taskId, new Set());
    }
    
    this.taskConnections.get(taskId)!.add({
      ws,
      userId,
      taskId,
    });
    
    console.log(`[WebSocket] User ${userId} subscribed to task ${taskId}`);
    
    // Send current task status immediately after subscription
    try {
      const { prisma } = await import('../config/database.js');
      const task = await prisma.documentTask.findFirst({
        where: { id: taskId, userId },
      });
      
      if (task) {
        // Send current status
        ws.send(JSON.stringify({
          type: 'status',
          taskId,
          status: task.status,
          currentPage: task.currentPage,
          totalPages: task.totalPages,
          error: task.error,
        }));
        
        // If task is in terminal state, send appropriate message
        if (task.status === 'completed') {
          ws.send(JSON.stringify({
            type: 'done',
            taskId,
            conversationId: task.conversationId,
          }));
        } else if (task.status === 'failed') {
          ws.send(JSON.stringify({
            type: 'error',
            taskId,
            error: task.error || 'Task failed',
          }));
        } else if (task.status === 'cancelled') {
          ws.send(JSON.stringify({
            type: 'cancelled',
            taskId,
          }));
        }
      }
    } catch (err) {
      console.error('[WebSocket] Error fetching task status:', err);
    }
  }
  
  /**
   * Unsubscribe a connection from task updates
   */
  private unsubscribeFromTask(ws: WebSocket, userId: string, taskId: string): void {
    const connections = this.taskConnections.get(taskId);
    if (connections) {
      for (const conn of connections) {
        if (conn.ws === ws && conn.userId === userId) {
          connections.delete(conn);
          break;
        }
      }
      
      if (connections.size === 0) {
        this.taskConnections.delete(taskId);
      }
    }
    
    console.log(`[WebSocket] User ${userId} unsubscribed from task ${taskId}`);
  }
  
  /**
   * Remove a connection on disconnect
   */
  private removeConnection(ws: WebSocket, userId: string): void {
    // Remove from user connections
    const userWs = this.userConnections.get(userId);
    if (userWs) {
      userWs.delete(ws);
      if (userWs.size === 0) {
        this.userConnections.delete(userId);
      }
    }
    
    // Remove from all task subscriptions
    for (const [taskId, connections] of this.taskConnections) {
      for (const conn of connections) {
        if (conn.ws === ws) {
          connections.delete(conn);
          break;
        }
      }
      
      if (connections.size === 0) {
        this.taskConnections.delete(taskId);
      }
    }
  }
  
  /**
   * Broadcast message to all connections subscribed to a task
   */
  broadcastToTask(taskId: string, message: WSMessage): void {
    const connections = this.taskConnections.get(taskId);
    if (!connections || connections.size === 0) {
      return;
    }
    
    const data = JSON.stringify({ ...message, taskId });
    
    for (const conn of connections) {
      if (conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(data);
      }
    }
  }
  
  /**
   * Send message to a specific user
   */
  sendToUser(userId: string, message: WSMessage): void {
    const connections = this.userConnections.get(userId);
    if (!connections || connections.size === 0) {
      return;
    }
    
    const data = JSON.stringify(message);
    
    for (const ws of connections) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }
  
  /**
   * Get connection statistics
   */
  getStats(): { totalConnections: number; taskSubscriptions: number } {
    let totalConnections = 0;
    for (const connections of this.userConnections.values()) {
      totalConnections += connections.size;
    }
    
    return {
      totalConnections,
      taskSubscriptions: this.taskConnections.size,
    };
  }
}

// ============================================================
// Singleton Instance
// ============================================================

let wsServiceInstance: WebSocketService | null = null;

export function initializeWebSocket(server: Server): WebSocketService {
  if (!wsServiceInstance) {
    wsServiceInstance = new WebSocketService();
    wsServiceInstance.initialize(server);
  }
  return wsServiceInstance;
}

export function getWebSocketService(): Pick<WebSocketService, 'broadcastToTask' | 'sendToUser' | 'getStats'> {
  if (!wsServiceInstance) {
    // Return a dummy service that does nothing if not initialized
    // This prevents errors during development/testing
    return {
      broadcastToTask: () => {},
      sendToUser: () => {},
      getStats: () => ({ totalConnections: 0, taskSubscriptions: 0 }),
    };
  }
  return wsServiceInstance;
}
