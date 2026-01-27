import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { config, validateEnv } from './config/env.js';
import { prisma } from './config/database.js';
import './config/passport.js'; // Initialize passport strategies
import passport from 'passport';
import routes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { initializeWebSocket } from './services/websocketService.js';

// Validate environment variables
validateEnv();

const app = express();

// ============================================================
// Middleware
// ============================================================

// CORS - 支持前端和浏览器插件
app.use(cors({
  origin: (origin, callback) => {
    // 允许的来源
    const allowedOrigins = [
      config.frontendUrl,
      'chrome-extension://', // Chrome 插件
      'moz-extension://', // Firefox 插件
    ];
    
    // 无 origin（如插件直接请求）或匹配允许的来源
    if (!origin || allowedOrigins.some(allowed => origin.startsWith(allowed)) || origin === config.frontendUrl) {
      callback(null, true);
    } else {
      callback(null, true); // 开发环境允许所有来源
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Passport initialization
app.use(passport.initialize());

// ============================================================
// Routes
// ============================================================

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api', routes);

// ============================================================
// Error Handling
// ============================================================

app.use(notFoundHandler);
app.use(errorHandler);

// ============================================================
// Server
// ============================================================

const PORT = config.port;

// Create HTTP server for Express and WebSocket
const server = createServer(app);

async function main() {
  try {
    // Test database connection
    await prisma.$connect();
    console.log('✅ Database connected');
    
    // Initialize WebSocket server
    initializeWebSocket(server);
    console.log('✅ WebSocket server initialized');
    
    server.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`🔌 WebSocket available at ws://localhost:${PORT}/ws`);
      console.log(`📝 API documentation: http://localhost:${PORT}/api`);
      console.log(`🌐 Frontend URL: ${config.frontendUrl}`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

main();

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down...');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  process.exit(0);
});
