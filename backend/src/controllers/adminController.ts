import { Request, Response } from 'express';
import { body } from 'express-validator';
import os from 'os';
import { execSync } from 'child_process';
import { prisma } from '../config/database.js';
import { 
  validateAdminCredentials, 
  generateAdminToken,
  AdminAuthenticatedRequest 
} from '../middlewares/adminAuth.js';

// ============================================================
// Validation Schemas
// ============================================================

export const loginValidation = [
  body('username').notEmpty().withMessage('用户名不能为空'),
  body('password').notEmpty().withMessage('密码不能为空'),
];

// ============================================================
// Admin Login
// ============================================================

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { username, password } = req.body;
    
    if (!validateAdminCredentials(username, password)) {
      res.status(401).json({
        success: false,
        error: '用户名或密码错误',
      });
      return;
    }
    
    const token = generateAdminToken();
    
    res.json({
      success: true,
      data: {
        token,
        admin: {
          username,
          role: 'admin',
        },
      },
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({
      success: false,
      error: '登录失败',
    });
  }
};

// ============================================================
// Get Dashboard Stats
// ============================================================

export const getStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekStart = new Date(todayStart);
    weekStart.setDate(weekStart.getDate() - 7);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    
    // User statistics
    const [
      totalUsers,
      todayUsers,
      weekUsers,
      monthUsers,
      activeUsers,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { createdAt: { gte: todayStart } } }),
      prisma.user.count({ where: { createdAt: { gte: weekStart } } }),
      prisma.user.count({ where: { createdAt: { gte: monthStart } } }),
      prisma.user.count({ where: { lastSyncAt: { gte: weekStart } } }),
    ]);
    
    // Content statistics
    const [
      totalConversations,
      totalMessages,
      totalCards,
      totalDocumentTasks,
      totalCategories,
      totalPosts,
      totalGeneratedNotes,
    ] = await Promise.all([
      prisma.conversation.count(),
      prisma.message.count(),
      prisma.knowledgeCard.count(),
      prisma.documentTask.count(),
      prisma.category.count(),
      prisma.post.count(),
      prisma.generatedNote.count(),
    ]);
    
    // Recent activity (last 24 hours)
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const [
      recentConversations,
      recentCards,
      recentPosts,
    ] = await Promise.all([
      prisma.conversation.count({ where: { createdAt: { gte: yesterday } } }),
      prisma.knowledgeCard.count({ where: { createdAt: { gte: yesterday } } }),
      prisma.post.count({ where: { createdAt: { gte: yesterday } } }),
    ]);
    
    res.json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          today: todayUsers,
          thisWeek: weekUsers,
          thisMonth: monthUsers,
          active: activeUsers,
        },
        content: {
          conversations: totalConversations,
          messages: totalMessages,
          cards: totalCards,
          documentTasks: totalDocumentTasks,
          categories: totalCategories,
          posts: totalPosts,
          generatedNotes: totalGeneratedNotes,
        },
        recent: {
          conversations: recentConversations,
          cards: recentCards,
          posts: recentPosts,
        },
      },
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({
      success: false,
      error: '获取统计数据失败',
    });
  }
};

// ============================================================
// Get Users List
// ============================================================

export const getUsers = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    const search = req.query.search as string || '';
    
    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          name: true,
          avatar: true,
          createdAt: true,
          lastSyncAt: true,
          isBetaUser: true,
          allowedModels: true,
          inviteCode: {
            select: { code: true, allowedModels: true },
          },
          apiAssignments: {
            where: { isActive: true },
            select: {
              id: true,
              apiKey: {
                select: { keyPrefix: true, provider: true, supportedModels: true },
              },
            },
          },
          _count: {
            select: {
              conversations: true,
              cards: true,
              categories: true,
              posts: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);
    
    res.json({
      success: true,
      data: {
        users: users.map(user => ({
          id: user.id,
          email: user.email,
          name: user.name,
          avatar: user.avatar,
          createdAt: user.createdAt,
          lastSyncAt: user.lastSyncAt,
          isBetaUser: user.isBetaUser,
          allowedModels: user.allowedModels,
          inviteCode: user.inviteCode?.code,
          inviteCodeAllowedModels: user.inviteCode?.allowedModels,
          activeApiKey: user.apiAssignments[0]?.apiKey ? {
            keyPrefix: user.apiAssignments[0].apiKey.keyPrefix,
            provider: user.apiAssignments[0].apiKey.provider,
            supportedModels: user.apiAssignments[0].apiKey.supportedModels,
          } : null,
          stats: {
            conversations: user._count.conversations,
            cards: user._count.cards,
            categories: user._count.categories,
            posts: user._count.posts,
          },
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      error: '获取用户列表失败',
    });
  }
};

// ============================================================
// Delete User
// ============================================================

export const deleteUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    // Get user info first
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        isBetaUser: true,
        apiAssignments: {
          select: {
            id: true,
            apiKeyId: true,
            isActive: true,
          },
        },
      },
    });
    
    if (!user) {
      res.status(404).json({
        success: false,
        error: '用户不存在',
      });
      return;
    }
    
    // If beta user, release their API key assignments
    let releasedApiKeys = 0;
    if (user.isBetaUser && user.apiAssignments.length > 0) {
      // Deactivate all API key assignments for this user
      // This makes the API keys available for other users
      const result = await prisma.apiKeyAssignment.updateMany({
        where: { 
          userId: id,
          isActive: true,
        },
        data: {
          isActive: false,
          switchedAt: new Date(),
          switchReason: '用户被删除',
        },
      });
      releasedApiKeys = result.count;
    }
    
    // Delete the user (this will cascade delete related data based on schema)
    await prisma.user.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: `用户 ${user.email} 已删除${releasedApiKeys > 0 ? `，释放了 ${releasedApiKeys} 个 API 密钥分配` : ''}`,
      data: {
        deletedUser: {
          id: user.id,
          email: user.email,
          name: user.name,
          isBetaUser: user.isBetaUser,
        },
        releasedApiKeys,
      },
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      error: '删除用户失败',
    });
  }
};

// ============================================================
// Update User (Admin)
// ============================================================

export const updateUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { allowedModels, isBetaUser } = req.body;
    
    const user = await prisma.user.update({
      where: { id },
      data: {
        ...(allowedModels !== undefined && { allowedModels }),
        ...(isBetaUser !== undefined && { isBetaUser }),
      },
      select: {
        id: true,
        email: true,
        name: true,
        isBetaUser: true,
        allowedModels: true,
      },
    });
    
    res.json({
      success: true,
      data: user,
      message: '用户信息已更新',
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({
      success: false,
      error: '更新用户信息失败',
    });
  }
};

// ============================================================
// Get Server Status
// ============================================================

export const getServerStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const uptime = process.uptime();
    const memoryUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();
    
    // System memory
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;
    
    // CPU info
    const cpus = os.cpus();
    const loadAvg = os.loadavg();
    
    // Disk space
    const diskInfo = getDiskSpace();
    
    // Database connection check
    let dbStatus = 'connected';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = 'disconnected';
    }
    
    res.json({
      success: true,
      data: {
        server: {
          nodeVersion: process.version,
          platform: process.platform,
          arch: process.arch,
          uptime: uptime,
          uptimeFormatted: formatUptime(uptime),
        },
        memory: {
          total: formatBytes(totalMemory),
          used: formatBytes(usedMemory),
          free: formatBytes(freeMemory),
          usagePercent: ((usedMemory / totalMemory) * 100).toFixed(2),
          process: {
            heapTotal: formatBytes(memoryUsage.heapTotal),
            heapUsed: formatBytes(memoryUsage.heapUsed),
            rss: formatBytes(memoryUsage.rss),
            external: formatBytes(memoryUsage.external),
          },
        },
        disk: diskInfo,
        cpu: {
          cores: cpus.length,
          model: cpus[0]?.model || 'Unknown',
          loadAverage: {
            '1min': loadAvg[0].toFixed(2),
            '5min': loadAvg[1].toFixed(2),
            '15min': loadAvg[2].toFixed(2),
          },
          usage: {
            user: cpuUsage.user,
            system: cpuUsage.system,
          },
        },
        database: {
          status: dbStatus,
        },
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Get server status error:', error);
    res.status(500).json({
      success: false,
      error: '获取服务器状态失败',
    });
  }
};

// ============================================================
// Helper Functions
// ============================================================

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

interface DiskInfo {
  path: string;
  total: string;
  used: string;
  free: string;
  usagePercent: string;
}

function getDiskSpace(): DiskInfo[] {
  try {
    const platform = os.platform();
    let output: string;
    
    if (platform === 'win32') {
      // Windows: use wmic
      output = execSync('wmic logicaldisk get size,freespace,caption', { encoding: 'utf8' });
      const lines = output.trim().split('\n').slice(1); // Skip header
      const disks: DiskInfo[] = [];
      
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 3) {
          const caption = parts[0];
          const freeSpace = parseInt(parts[1]) || 0;
          const size = parseInt(parts[2]) || 0;
          if (size > 0) {
            const used = size - freeSpace;
            disks.push({
              path: caption,
              total: formatBytes(size),
              used: formatBytes(used),
              free: formatBytes(freeSpace),
              usagePercent: ((used / size) * 100).toFixed(2),
            });
          }
        }
      }
      return disks;
    } else {
      // Unix/Linux/Mac: use df
      output = execSync('df -P /', { encoding: 'utf8' });
      const lines = output.trim().split('\n');
      if (lines.length >= 2) {
        const parts = lines[1].split(/\s+/);
        // Filesystem, 1K-blocks, Used, Available, Capacity, Mounted
        const totalKB = parseInt(parts[1]) || 0;
        const usedKB = parseInt(parts[2]) || 0;
        const availKB = parseInt(parts[3]) || 0;
        const usagePercent = parts[4]?.replace('%', '') || '0';
        
        return [{
          path: parts[5] || '/',
          total: formatBytes(totalKB * 1024),
          used: formatBytes(usedKB * 1024),
          free: formatBytes(availKB * 1024),
          usagePercent,
        }];
      }
    }
  } catch (error) {
    console.error('Failed to get disk space:', error);
  }
  
  return [{
    path: '/',
    total: 'N/A',
    used: 'N/A',
    free: 'N/A',
    usagePercent: '0',
  }];
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  
  const parts = [];
  if (days > 0) parts.push(`${days}天`);
  if (hours > 0) parts.push(`${hours}小时`);
  if (minutes > 0) parts.push(`${minutes}分钟`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs}秒`);
  
  return parts.join(' ');
}

// Generate random invite code
function generateRandomCode(length: number = 8): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Mask API key for display
function maskApiKey(key: string): string {
  if (key.length <= 12) {
    return '****' + key.slice(-4);
  }
  return key.slice(0, 4) + '****' + key.slice(-4);
}

// ============================================================
// Invite Code Management
// ============================================================

export const createInviteCodeValidation = [
  body('code').optional().trim(),
  body('description').optional().trim(),
  body('maxUses').optional().isInt({ min: 1 }),
  body('expiresAt').optional().isISO8601(),
  body('allowedModels').optional().isArray(),
];

export const createInviteCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const { code, description, maxUses, expiresAt, allowedModels } = req.body;
    
    // Generate or use provided code
    const inviteCode = code || generateRandomCode(8);
    
    // Check if code already exists
    const existing = await prisma.inviteCode.findUnique({
      where: { code: inviteCode },
    });
    
    if (existing) {
      res.status(409).json({
        success: false,
        error: '该内测码已存在',
      });
      return;
    }
    
    const newCode = await prisma.inviteCode.create({
      data: {
        code: inviteCode,
        description,
        maxUses: maxUses || 1,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        allowedModels: allowedModels || [],
      },
    });
    
    res.status(201).json({
      success: true,
      data: newCode,
    });
  } catch (error) {
    console.error('Create invite code error:', error);
    res.status(500).json({
      success: false,
      error: '创建内测码失败',
    });
  }
};

export const getInviteCodes = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    
    const [codes, total] = await Promise.all([
      prisma.inviteCode.findMany({
        include: {
          _count: {
            select: { users: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.inviteCode.count(),
    ]);
    
    res.json({
      success: true,
      data: {
        codes: codes.map(code => ({
          ...code,
          usersCount: code._count.users,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get invite codes error:', error);
    res.status(500).json({
      success: false,
      error: '获取内测码列表失败',
    });
  }
};

export const updateInviteCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { description, maxUses, isActive, expiresAt, allowedModels } = req.body;
    
    const code = await prisma.inviteCode.update({
      where: { id },
      data: {
        ...(description !== undefined && { description }),
        ...(maxUses !== undefined && { maxUses }),
        ...(isActive !== undefined && { isActive }),
        ...(expiresAt !== undefined && { expiresAt: expiresAt ? new Date(expiresAt) : null }),
        ...(allowedModels !== undefined && { allowedModels }),
      },
    });
    
    res.json({
      success: true,
      data: code,
    });
  } catch (error) {
    console.error('Update invite code error:', error);
    res.status(500).json({
      success: false,
      error: '更新内测码失败',
    });
  }
};

export const deleteInviteCode = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    await prisma.inviteCode.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: '内测码已删除',
    });
  } catch (error) {
    console.error('Delete invite code error:', error);
    res.status(500).json({
      success: false,
      error: '删除内测码失败',
    });
  }
};

// ============================================================
// API Key Pool Management
// ============================================================

export const createApiKeyValidation = [
  body('apiKey').notEmpty().withMessage('API 密钥不能为空'),
  body('provider').optional().trim(),
  body('description').optional().trim(),
  body('dailyLimit').optional().isInt({ min: 1 }),
  body('totalLimit').optional().isInt({ min: 1 }),
];

export const createApiKey = async (req: Request, res: Response): Promise<void> => {
  try {
    const { apiKey, provider, description, dailyLimit, totalLimit } = req.body;
    
    const newKey = await prisma.apiKeyPool.create({
      data: {
        apiKey,
        provider: provider || 'google',
        description,
        dailyLimit: dailyLimit || 1500,
        totalLimit,
      },
    });
    
    res.status(201).json({
      success: true,
      data: {
        ...newKey,
        apiKey: maskApiKey(newKey.apiKey),
      },
    });
  } catch (error) {
    console.error('Create API key error:', error);
    res.status(500).json({
      success: false,
      error: '添加 API 密钥失败',
    });
  }
};

/**
 * 获取 API 密钥池中的厂商及其支持的模型
 * GET /admin/api-keys/providers
 */
export const getApiKeyProviders = async (req: Request, res: Response): Promise<void> => {
  try {
    // 获取所有活跃的 API 密钥，按厂商分组
    const keys = await prisma.apiKeyPool.findMany({
      where: { isActive: true, isValid: true },
      select: {
        provider: true,
        supportedModels: true,
        defaultModel: true,
      },
    });
    
    // 按厂商分组，合并所有支持的模型
    const providersMap = new Map<string, Set<string>>();
    
    for (const key of keys) {
      if (!providersMap.has(key.provider)) {
        providersMap.set(key.provider, new Set());
      }
      const modelSet = providersMap.get(key.provider)!;
      
      // 添加支持的模型
      if (key.supportedModels && key.supportedModels.length > 0) {
        key.supportedModels.forEach(m => modelSet.add(m));
      }
      // 添加默认模型
      if (key.defaultModel) {
        modelSet.add(key.defaultModel);
      }
    }
    
    // 转换为数组格式
    const providers = Array.from(providersMap.entries()).map(([provider, models]) => ({
      provider,
      providerName: getProviderDisplayName(provider as ApiProvider),
      models: Array.from(models).sort(),
    }));
    
    res.json({
      success: true,
      data: { providers },
    });
  } catch (error) {
    console.error('Get API key providers error:', error);
    res.status(500).json({
      success: false,
      error: '获取厂商列表失败',
    });
  }
};

export const getApiKeys = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    
    const [keys, total] = await Promise.all([
      prisma.apiKeyPool.findMany({
        include: {
          assignments: {
            where: { isActive: true },
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
          _count: {
            select: { assignments: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.apiKeyPool.count(),
    ]);
    
    // Calculate total daily usage for each key
    const keysWithStats = await Promise.all(keys.map(async (key) => {
      const totalDailyUsage = await prisma.apiKeyAssignment.aggregate({
        where: { apiKeyId: key.id },
        _sum: { dailyUsage: true },
      });
      
      return {
        id: key.id,
        provider: key.provider,
        apiKey: maskApiKey(key.apiKey),
        keyPrefix: key.keyPrefix,
        description: key.description,
        dailyLimit: key.dailyLimit,
        totalLimit: key.totalLimit,
        rpmLimit: key.rpmLimit,
        tpmLimit: key.tpmLimit,
        totalUsage: key.totalUsage,
        totalTokens: key.totalTokens,
        isActive: key.isActive,
        isExhausted: key.isExhausted,
        isValid: key.isValid,
        validationError: key.validationError,
        lastValidatedAt: key.lastValidatedAt,
        supportedModels: key.supportedModels,
        defaultModel: key.defaultModel,
        createdAt: key.createdAt,
        updatedAt: key.updatedAt,
        assignmentsCount: key._count.assignments,
        activeAssignments: key.assignments.map(a => ({
          userId: a.user.id,
          userName: a.user.name,
          userEmail: a.user.email,
          usageCount: a.usageCount,
          dailyUsage: a.dailyUsage,
        })),
        currentDailyUsage: totalDailyUsage._sum.dailyUsage || 0,
      };
    }));
    
    res.json({
      success: true,
      data: {
        keys: keysWithStats,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get API keys error:', error);
    res.status(500).json({
      success: false,
      error: '获取 API 密钥列表失败',
    });
  }
};

export const updateApiKey = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { description, dailyLimit, totalLimit, isActive, isExhausted, defaultModel } = req.body;
    
    const key = await prisma.apiKeyPool.update({
      where: { id },
      data: {
        ...(description !== undefined && { description }),
        ...(dailyLimit !== undefined && { dailyLimit }),
        ...(totalLimit !== undefined && { totalLimit }),
        ...(isActive !== undefined && { isActive }),
        ...(isExhausted !== undefined && { isExhausted }),
        ...(defaultModel !== undefined && { defaultModel }),
      },
    });
    
    res.json({
      success: true,
      data: {
        ...key,
        apiKey: maskApiKey(key.apiKey),
      },
    });
  } catch (error) {
    console.error('Update API key error:', error);
    res.status(500).json({
      success: false,
      error: '更新 API 密钥失败',
    });
  }
};

export const deleteApiKey = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    // Check if there are active assignments
    const activeAssignments = await prisma.apiKeyAssignment.count({
      where: { apiKeyId: id, isActive: true },
    });
    
    if (activeAssignments > 0) {
      res.status(400).json({
        success: false,
        error: `该密钥还有 ${activeAssignments} 个活跃分配，请先迁移用户`,
      });
      return;
    }
    
    await prisma.apiKeyPool.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: 'API 密钥已删除',
    });
  } catch (error) {
    console.error('Delete API key error:', error);
    res.status(500).json({
      success: false,
      error: '删除 API 密钥失败',
    });
  }
};

// ============================================================
// API Usage Statistics
// ============================================================

export const getApiUsageStats = async (req: Request, res: Response): Promise<void> => {
  try {
    // Get overall stats by provider
    const keysByProvider = await prisma.apiKeyPool.groupBy({
      by: ['provider'],
      _count: { id: true },
      where: { isActive: true },
    });
    
    const [
      totalKeys,
      activeKeys,
      exhaustedKeys,
      invalidKeys,
      totalAssignments,
      activeAssignments,
      betaUsers,
    ] = await Promise.all([
      prisma.apiKeyPool.count(),
      prisma.apiKeyPool.count({ where: { isActive: true, isExhausted: false, isValid: true } }),
      prisma.apiKeyPool.count({ where: { isExhausted: true } }),
      prisma.apiKeyPool.count({ where: { isValid: false } }),
      prisma.apiKeyAssignment.count(),
      prisma.apiKeyAssignment.count({ where: { isActive: true } }),
      prisma.user.count({ where: { isBetaUser: true } }),
    ]);
    
    // Get usage aggregates
    const usageStats = await prisma.apiKeyAssignment.aggregate({
      _sum: {
        usageCount: true,
        dailyUsage: true,
      },
    });
    
    // Get top users by usage
    const topUsers = await prisma.apiKeyAssignment.findMany({
      where: { isActive: true },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        apiKey: {
          select: { provider: true },
        },
      },
      orderBy: { usageCount: 'desc' },
      take: 10,
    });
    
    res.json({
      success: true,
      data: {
        keys: {
          total: totalKeys,
          active: activeKeys,
          exhausted: exhaustedKeys,
          invalid: invalidKeys,
          byProvider: keysByProvider.map(p => ({
            provider: p.provider,
            count: p._count.id,
          })),
        },
        assignments: {
          total: totalAssignments,
          active: activeAssignments,
        },
        users: {
          betaTotal: betaUsers,
        },
        usage: {
          totalCalls: usageStats._sum.usageCount || 0,
          todayCalls: usageStats._sum.dailyUsage || 0,
        },
        topUsers: topUsers.map(a => ({
          userId: a.user.id,
          userName: a.user.name,
          userEmail: a.user.email,
          provider: a.apiKey.provider,
          usageCount: a.usageCount,
          dailyUsage: a.dailyUsage,
        })),
      },
    });
  } catch (error) {
    console.error('Get API usage stats error:', error);
    res.status(500).json({
      success: false,
      error: '获取 API 使用统计失败',
    });
  }
};

// ============================================================
// Batch Import & Validation
// ============================================================

import {
  validateApiKey as validateApiKeyService,
  validateApiKeyWithProvider,
  validateApiKeysBatch,
  detectProvider,
  generateKeyPrefix,
  getDefaultLimits,
  getDefaultModel,
  getProviderDisplayName,
  ApiProvider,
} from '../services/apiKeyValidationService.js';

/**
 * 批量导入 API 密钥
 * POST /admin/api-keys/batch
 */
export const batchImportApiKeys = async (req: Request, res: Response): Promise<void> => {
  try {
    const { keys, validateFirst = true, dailyLimit: customDailyLimit, provider: manualProvider } = req.body;
    
    if (!keys || !Array.isArray(keys) && typeof keys !== 'string') {
      res.status(400).json({
        success: false,
        error: '请提供 API 密钥列表',
      });
      return;
    }
    
    // 解析密钥列表（支持字符串或数组）
    const keyList: string[] = typeof keys === 'string'
      ? keys.split('\n').map(k => k.trim()).filter(k => k && !k.startsWith('#') && !k.startsWith('//'))
      : keys;
    
    if (keyList.length === 0) {
      res.status(400).json({
        success: false,
        error: '没有有效的 API 密钥',
      });
      return;
    }
    
    // 检查重复
    const existingKeys = await prisma.apiKeyPool.findMany({
      where: { apiKey: { in: keyList } },
      select: { apiKey: true },
    });
    const existingKeySet = new Set(existingKeys.map(k => k.apiKey));
    
    const results: Array<{
      key: string;
      keyPrefix: string;
      provider: string;
      providerName: string;
      status: 'success' | 'duplicate' | 'invalid' | 'error';
      error?: string;
      id?: string;
    }> = [];
    
    for (const apiKey of keyList) {
      // 使用手动指定的厂商，否则自动检测
      const detectedProvider = manualProvider && manualProvider !== 'auto' 
        ? (manualProvider as ApiProvider) 
        : detectProvider(apiKey);
      
      // 跳过重复
      if (existingKeySet.has(apiKey)) {
        results.push({
          key: apiKey,
          keyPrefix: generateKeyPrefix(apiKey),
          provider: detectedProvider,
          providerName: getProviderDisplayName(detectedProvider),
          status: 'duplicate',
          error: '密钥已存在',
        });
        continue;
      }
      
      let isValid = true;
      let validationError: string | undefined;
      let provider = detectedProvider;
      let supportedModels: string[] = [];
      let defaultModel: string | undefined;
      let quotaInfo: Record<string, unknown> | undefined;
      
      // 可选验证
      if (validateFirst) {
        // 如果手动指定了厂商，使用指定厂商验证
        const validation = manualProvider && manualProvider !== 'auto'
          ? await validateApiKeyWithProvider(apiKey, manualProvider as ApiProvider)
          : await validateApiKeyService(apiKey);
        isValid = validation.isValid;
        provider = validation.provider;
        validationError = validation.error;
        supportedModels = validation.supportedModels || [];
        defaultModel = validation.defaultModel;
        quotaInfo = validation.quotaInfo as Record<string, unknown> | undefined;
      }
      
      if (!isValid) {
        results.push({
          key: apiKey,
          keyPrefix: generateKeyPrefix(apiKey),
          provider,
          providerName: getProviderDisplayName(provider),
          status: 'invalid',
          error: validationError,
        });
        continue;
      }
      
      try {
        const limits = getDefaultLimits(provider);
        // 使用自定义限制，如果没有则使用默认值
        const finalDailyLimit = customDailyLimit && customDailyLimit > 0 
          ? customDailyLimit 
          : limits.dailyLimit;
        
        const newKey = await prisma.apiKeyPool.create({
          data: {
            apiKey,
            keyPrefix: generateKeyPrefix(apiKey),
            provider,
            isValid: true,
            isActive: true,
            dailyLimit: finalDailyLimit,
            rpmLimit: limits.rpmLimit,
            tpmLimit: limits.tpmLimit,
            supportedModels,
            defaultModel: defaultModel || getDefaultModel(provider),
            lastValidatedAt: new Date(),
            quotaInfo: quotaInfo ? JSON.parse(JSON.stringify(quotaInfo)) : undefined,
          },
        });
        
        results.push({
          key: apiKey,
          keyPrefix: generateKeyPrefix(apiKey),
          provider,
          providerName: getProviderDisplayName(provider),
          status: 'success',
          id: newKey.id,
        });
        
        existingKeySet.add(apiKey);
      } catch (error) {
        results.push({
          key: apiKey,
          keyPrefix: generateKeyPrefix(apiKey),
          provider,
          providerName: getProviderDisplayName(provider),
          status: 'error',
          error: error instanceof Error ? error.message : '保存失败',
        });
      }
    }
    
    const successCount = results.filter(r => r.status === 'success').length;
    const duplicateCount = results.filter(r => r.status === 'duplicate').length;
    const invalidCount = results.filter(r => r.status === 'invalid').length;
    const errorCount = results.filter(r => r.status === 'error').length;
    
    res.json({
      success: true,
      data: {
        summary: {
          total: keyList.length,
          success: successCount,
          duplicate: duplicateCount,
          invalid: invalidCount,
          error: errorCount,
        },
        results,
      },
    });
  } catch (error) {
    console.error('Batch import API keys error:', error);
    res.status(500).json({
      success: false,
      error: '批量导入失败',
    });
  }
};

/**
 * 验证单个 API 密钥（不保存）
 * POST /admin/api-keys/validate
 */
export const validateSingleApiKey = async (req: Request, res: Response): Promise<void> => {
  try {
    const { apiKey } = req.body;
    
    if (!apiKey) {
      res.status(400).json({
        success: false,
        error: 'API 密钥不能为空',
      });
      return;
    }
    
    const result = await validateApiKeyService(apiKey);
    
    res.json({
      success: true,
      data: {
        ...result,
        providerName: getProviderDisplayName(result.provider),
      },
    });
  } catch (error) {
    console.error('Validate API key error:', error);
    res.status(500).json({
      success: false,
      error: '验证失败',
    });
  }
};

/**
 * 重新验证密钥池中的密钥
 * POST /admin/api-keys/:id/revalidate
 */
export const revalidateApiKey = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    const key = await prisma.apiKeyPool.findUnique({ where: { id } });
    
    if (!key) {
      res.status(404).json({
        success: false,
        error: 'API 密钥不存在',
      });
      return;
    }
    
    const result = await validateApiKeyService(key.apiKey);
    
    const updatedKey = await prisma.apiKeyPool.update({
      where: { id },
      data: {
        isValid: result.isValid,
        validationError: result.error,
        lastValidatedAt: new Date(),
        supportedModels: result.supportedModels || [],
        defaultModel: result.defaultModel,
        quotaInfo: result.quotaInfo ? JSON.parse(JSON.stringify(result.quotaInfo)) : undefined,
      },
    });
    
    res.json({
      success: true,
      data: {
        ...updatedKey,
        apiKey: maskApiKey(updatedKey.apiKey),
        validation: result,
      },
    });
  } catch (error) {
    console.error('Revalidate API key error:', error);
    res.status(500).json({
      success: false,
      error: '重新验证失败',
    });
  }
};

/**
 * 获取 API 密钥详情（包含分配信息）
 * GET /admin/api-keys/:id/details
 */
export const getApiKeyDetails = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    const key = await prisma.apiKeyPool.findUnique({
      where: { id },
      include: {
        assignments: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                avatar: true,
                createdAt: true,
                isBetaUser: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    
    if (!key) {
      res.status(404).json({
        success: false,
        error: 'API 密钥不存在',
      });
      return;
    }
    
    // 计算统计信息
    const totalDailyUsage = key.assignments.reduce((sum, a) => sum + a.dailyUsage, 0);
    const totalUsageCount = key.assignments.reduce((sum, a) => sum + a.usageCount, 0);
    const activeAssignments = key.assignments.filter(a => a.isActive);
    const inactiveAssignments = key.assignments.filter(a => !a.isActive);
    
    res.json({
      success: true,
      data: {
        id: key.id,
        provider: key.provider,
        providerName: getProviderDisplayName(key.provider as ApiProvider),
        apiKey: maskApiKey(key.apiKey),
        keyPrefix: key.keyPrefix,
        description: key.description,
        
        // 限制
        dailyLimit: key.dailyLimit,
        totalLimit: key.totalLimit,
        rpmLimit: key.rpmLimit,
        tpmLimit: key.tpmLimit,
        
        // 使用统计
        totalUsage: key.totalUsage,
        totalTokens: key.totalTokens,
        currentDailyUsage: totalDailyUsage,
        
        // 状态
        isActive: key.isActive,
        isExhausted: key.isExhausted,
        isValid: key.isValid,
        validationError: key.validationError,
        lastValidatedAt: key.lastValidatedAt,
        
        // 模型
        supportedModels: key.supportedModels,
        defaultModel: key.defaultModel,
        
        // 时间
        createdAt: key.createdAt,
        updatedAt: key.updatedAt,
        
        // 分配信息
        assignments: {
          total: key.assignments.length,
          active: activeAssignments.length,
          inactive: inactiveAssignments.length,
          list: key.assignments.map(a => ({
            id: a.id,
            user: a.user,
            usageCount: a.usageCount,
            dailyUsage: a.dailyUsage,
            isActive: a.isActive,
            lastUsedAt: a.lastUsedAt,
            createdAt: a.createdAt,
            switchedAt: a.switchedAt,
            switchReason: a.switchReason,
          })),
        },
      },
    });
  } catch (error) {
    console.error('Get API key details error:', error);
    res.status(500).json({
      success: false,
      error: '获取密钥详情失败',
    });
  }
};

// ============================================================
// Data Management - Conversations
// ============================================================

/**
 * 获取对话列表
 * GET /admin/data/conversations
 */
export const getConversations = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    const search = req.query.search as string || '';
    const platform = req.query.platform as string || '';
    const userId = req.query.userId as string || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { note: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    if (platform) {
      where.platform = platform;
    }
    
    if (userId) {
      where.userId = userId;
    }
    
    const [conversations, total] = await Promise.all([
      prisma.conversation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
          category: {
            select: { id: true, name: true },
          },
          _count: {
            select: { messages: true },
          },
        },
      }),
      prisma.conversation.count({ where }),
    ]);
    
    res.json({
      success: true,
      data: {
        conversations: conversations.map(c => ({
          ...c,
          messageCount: c._count.messages,
          _count: undefined,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({
      success: false,
      error: '获取对话列表失败',
    });
  }
};

/**
 * 获取对话详情（含所有消息）
 * GET /admin/data/conversations/:id
 */
export const getConversationDetails = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    const conversation = await prisma.conversation.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        category: {
          select: { id: true, name: true },
        },
        messages: {
          orderBy: { timestamp: 'asc' },
        },
        tags: {
          include: {
            tag: true,
          },
        },
      },
    });
    
    if (!conversation) {
      res.status(404).json({
        success: false,
        error: '对话不存在',
      });
      return;
    }
    
    res.json({
      success: true,
      data: conversation,
    });
  } catch (error) {
    console.error('Get conversation details error:', error);
    res.status(500).json({
      success: false,
      error: '获取对话详情失败',
    });
  }
};

/**
 * 更新对话
 * PUT /admin/data/conversations/:id
 */
export const updateConversation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { title, note, annotation, isMeaningful, platform, categoryId } = req.body;
    
    const conversation = await prisma.conversation.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(note !== undefined && { note }),
        ...(annotation !== undefined && { annotation }),
        ...(isMeaningful !== undefined && { isMeaningful }),
        ...(platform !== undefined && { platform }),
        ...(categoryId !== undefined && { categoryId }),
      },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });
    
    res.json({
      success: true,
      data: conversation,
    });
  } catch (error) {
    console.error('Update conversation error:', error);
    res.status(500).json({
      success: false,
      error: '更新对话失败',
    });
  }
};

/**
 * 删除对话
 * DELETE /admin/data/conversations/:id
 */
export const deleteConversation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    await prisma.conversation.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: '对话已删除',
    });
  } catch (error) {
    console.error('Delete conversation error:', error);
    res.status(500).json({
      success: false,
      error: '删除对话失败',
    });
  }
};

// ============================================================
// Data Management - Messages
// ============================================================

/**
 * 获取消息列表
 * GET /admin/data/messages
 */
export const getMessages = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const skip = (page - 1) * limit;
    const search = req.query.search as string || '';
    const conversationId = req.query.conversationId as string || '';
    const role = req.query.role as string || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.content = { contains: search, mode: 'insensitive' };
    }
    
    if (conversationId) {
      where.conversationId = conversationId;
    }
    
    if (role) {
      where.role = role;
    }
    
    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where,
        skip,
        take: limit,
        orderBy: { timestamp: 'desc' },
        include: {
          conversation: {
            select: { 
              id: true, 
              title: true,
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
        },
      }),
      prisma.message.count({ where }),
    ]);
    
    res.json({
      success: true,
      data: {
        messages,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({
      success: false,
      error: '获取消息列表失败',
    });
  }
};

/**
 * 更新消息
 * PUT /admin/data/messages/:id
 */
export const updateMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { content, isExcluded } = req.body;
    
    const message = await prisma.message.update({
      where: { id },
      data: {
        ...(content !== undefined && { content }),
        ...(isExcluded !== undefined && { isExcluded }),
      },
    });
    
    res.json({
      success: true,
      data: message,
    });
  } catch (error) {
    console.error('Update message error:', error);
    res.status(500).json({
      success: false,
      error: '更新消息失败',
    });
  }
};

/**
 * 删除消息
 * DELETE /admin/data/messages/:id
 */
export const deleteMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    await prisma.message.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: '消息已删除',
    });
  } catch (error) {
    console.error('Delete message error:', error);
    res.status(500).json({
      success: false,
      error: '删除消息失败',
    });
  }
};

// ============================================================
// Data Management - Knowledge Cards
// ============================================================

/**
 * 获取知识卡片列表
 * GET /admin/data/cards
 */
export const getCards = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    const search = req.query.search as string || '';
    const userId = req.query.userId as string || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { front: { contains: search, mode: 'insensitive' } },
        { back: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    if (userId) {
      where.userId = userId;
    }
    
    const [cards, total] = await Promise.all([
      prisma.knowledgeCard.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
          category: {
            select: { id: true, name: true },
          },
          folder: {
            select: { id: true, name: true },
          },
        },
      }),
      prisma.knowledgeCard.count({ where }),
    ]);
    
    res.json({
      success: true,
      data: {
        cards,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get cards error:', error);
    res.status(500).json({
      success: false,
      error: '获取卡片列表失败',
    });
  }
};

/**
 * 获取知识卡片详情
 * GET /admin/data/cards/:id
 */
export const getCardDetails = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    const card = await prisma.knowledgeCard.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        category: {
          select: { id: true, name: true },
        },
        folder: {
          select: { id: true, name: true },
        },
        tags: {
          include: {
            tag: true,
          },
        },
        reviews: {
          orderBy: { reviewedAt: 'desc' },
          take: 10,
        },
      },
    });
    
    if (!card) {
      res.status(404).json({
        success: false,
        error: '卡片不存在',
      });
      return;
    }
    
    res.json({
      success: true,
      data: card,
    });
  } catch (error) {
    console.error('Get card details error:', error);
    res.status(500).json({
      success: false,
      error: '获取卡片详情失败',
    });
  }
};

/**
 * 更新知识卡片
 * PUT /admin/data/cards/:id
 */
export const updateCard = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { front, back, categoryId, folderId } = req.body;
    
    const card = await prisma.knowledgeCard.update({
      where: { id },
      data: {
        ...(front !== undefined && { front }),
        ...(back !== undefined && { back }),
        ...(categoryId !== undefined && { categoryId }),
        ...(folderId !== undefined && { folderId }),
      },
    });
    
    res.json({
      success: true,
      data: card,
    });
  } catch (error) {
    console.error('Update card error:', error);
    res.status(500).json({
      success: false,
      error: '更新卡片失败',
    });
  }
};

/**
 * 删除知识卡片
 * DELETE /admin/data/cards/:id
 */
export const deleteCard = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    await prisma.knowledgeCard.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: '卡片已删除',
    });
  } catch (error) {
    console.error('Delete card error:', error);
    res.status(500).json({
      success: false,
      error: '删除卡片失败',
    });
  }
};

// ============================================================
// Data Management - Generated Notes
// ============================================================

/**
 * 获取生成的笔记列表
 * GET /admin/data/generated-notes
 */
export const getGeneratedNotes = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    const search = req.query.search as string || '';
    const userId = req.query.userId as string || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { categoryName: { contains: search, mode: 'insensitive' } },
        { markdown: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    if (userId) {
      where.userId = userId;
    }
    
    const [notes, total] = await Promise.all([
      prisma.generatedNote.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          category: {
            select: { id: true, name: true },
          },
        },
      }),
      prisma.generatedNote.count({ where }),
    ]);
    
    // Get user info separately since there's no direct relation
    const userIds = [...new Set(notes.map(n => n.userId))];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true, email: true },
    });
    const userMap = new Map(users.map(u => [u.id, u]));
    
    const notesWithUser = notes.map(note => ({
      ...note,
      title: note.categoryName,
      content: note.markdown,
      user: userMap.get(note.userId) || { id: note.userId, name: 'Unknown', email: '' },
    }));
    
    res.json({
      success: true,
      data: {
        notes: notesWithUser,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get generated notes error:', error);
    res.status(500).json({
      success: false,
      error: '获取笔记列表失败',
    });
  }
};

/**
 * 更新生成的笔记
 * PUT /admin/data/generated-notes/:id
 */
export const updateGeneratedNote = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { title, content, categoryId } = req.body;
    
    const note = await prisma.generatedNote.update({
      where: { id },
      data: {
        ...(title !== undefined && { categoryName: title }),
        ...(content !== undefined && { markdown: content }),
        ...(categoryId !== undefined && { categoryId }),
      },
    });
    
    res.json({
      success: true,
      data: {
        ...note,
        title: note.categoryName,
        content: note.markdown,
      },
    });
  } catch (error) {
    console.error('Update generated note error:', error);
    res.status(500).json({
      success: false,
      error: '更新笔记失败',
    });
  }
};

/**
 * 删除生成的笔记
 * DELETE /admin/data/generated-notes/:id
 */
export const deleteGeneratedNote = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    await prisma.generatedNote.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: '笔记已删除',
    });
  } catch (error) {
    console.error('Delete generated note error:', error);
    res.status(500).json({
      success: false,
      error: '删除笔记失败',
    });
  }
};

// ============================================================
// Data Management - Posts
// ============================================================

/**
 * 获取帖子列表
 * GET /admin/data/posts
 */
export const getPosts = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    const search = req.query.search as string || '';
    const userId = req.query.userId as string || '';
    const isPublic = req.query.isPublic as string || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { content: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    if (userId) {
      where.userId = userId;
    }
    
    if (isPublic === 'true') {
      where.isPublic = true;
    } else if (isPublic === 'false') {
      where.isPublic = false;
    }
    
    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
          _count: {
            select: { 
              comments: true,
              likes: true,
            },
          },
        },
      }),
      prisma.post.count({ where }),
    ]);
    
    res.json({
      success: true,
      data: {
        posts: posts.map(p => ({
          ...p,
          commentCount: p._count.comments,
          likeCount: p._count.likes,
          _count: undefined,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({
      success: false,
      error: '获取帖子列表失败',
    });
  }
};

/**
 * 更新帖子
 * PUT /admin/data/posts/:id
 */
export const updatePost = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { title, content, isPublic, allowFork } = req.body;
    
    const post = await prisma.post.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(content !== undefined && { content }),
        ...(isPublic !== undefined && { isPublic }),
        ...(allowFork !== undefined && { allowFork }),
      },
    });
    
    res.json({
      success: true,
      data: post,
    });
  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({
      success: false,
      error: '更新帖子失败',
    });
  }
};

/**
 * 删除帖子
 * DELETE /admin/data/posts/:id
 */
export const deletePost = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    await prisma.post.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: '帖子已删除',
    });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({
      success: false,
      error: '删除帖子失败',
    });
  }
};

// ============================================================
// Data Management - Document Tasks
// ============================================================

/**
 * 获取文档任务列表
 * GET /admin/data/document-tasks
 */
export const getDocumentTasks = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    const status = req.query.status as string || '';
    const userId = req.query.userId as string || '';
    
    const where: Record<string, unknown> = {};
    
    if (status) {
      where.status = status;
    }
    
    if (userId) {
      where.userId = userId;
    }
    
    const [tasks, total] = await Promise.all([
      prisma.documentTask.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.documentTask.count({ where }),
    ]);
    
    // Get user info separately since there's no direct relation
    const userIds = [...new Set(tasks.map(t => t.userId))];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true, email: true },
    });
    const userMap = new Map(users.map(u => [u.id, u]));
    
    const tasksWithUser = tasks.map(task => ({
      ...task,
      progress: task.totalPages > 0 ? Math.round((task.currentPage / task.totalPages) * 100) : 0,
      user: userMap.get(task.userId) || { id: task.userId, name: 'Unknown', email: '' },
    }));
    
    res.json({
      success: true,
      data: {
        tasks: tasksWithUser,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get document tasks error:', error);
    res.status(500).json({
      success: false,
      error: '获取文档任务列表失败',
    });
  }
};

/**
 * 删除文档任务
 * DELETE /admin/data/document-tasks/:id
 */
export const deleteDocumentTask = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    
    await prisma.documentTask.delete({
      where: { id },
    });
    
    res.json({
      success: true,
      message: '文档任务已删除',
    });
  } catch (error) {
    console.error('Delete document task error:', error);
    res.status(500).json({
      success: false,
      error: '删除文档任务失败',
    });
  }
};

// ============================================================
// Data Management - Stats & Summary
// ============================================================

/**
 * 获取各类数据的统计数量
 * GET /admin/data/counts
 */
export const getDataCounts = async (req: Request, res: Response): Promise<void> => {
  try {
    const [
      conversations,
      messages,
      cards,
      generatedNotes,
      posts,
      documentTasks,
      categories,
      shares,
    ] = await Promise.all([
      prisma.conversation.count(),
      prisma.message.count(),
      prisma.knowledgeCard.count(),
      prisma.generatedNote.count(),
      prisma.post.count(),
      prisma.documentTask.count(),
      prisma.category.count(),
      prisma.share.count(),
    ]);
    
    res.json({
      success: true,
      data: {
        conversations,
        messages,
        cards,
        generatedNotes,
        posts,
        documentTasks,
        categories,
        shares,
      },
    });
  } catch (error) {
    console.error('Get data counts error:', error);
    res.status(500).json({
      success: false,
      error: '获取数据统计失败',
    });
  }
};

/**
 * 批量删除数据
 * DELETE /admin/data/batch
 */
export const batchDeleteData = async (req: Request, res: Response): Promise<void> => {
  try {
    const { type, ids } = req.body;
    
    if (!type || !Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({
        success: false,
        error: '请提供有效的数据类型和 ID 列表',
      });
      return;
    }
    
    let deletedCount = 0;
    
    switch (type) {
      case 'conversations':
        const convResult = await prisma.conversation.deleteMany({
          where: { id: { in: ids } },
        });
        deletedCount = convResult.count;
        break;
      case 'messages':
        const msgResult = await prisma.message.deleteMany({
          where: { id: { in: ids } },
        });
        deletedCount = msgResult.count;
        break;
      case 'cards':
        const cardResult = await prisma.knowledgeCard.deleteMany({
          where: { id: { in: ids } },
        });
        deletedCount = cardResult.count;
        break;
      case 'generatedNotes':
        const noteResult = await prisma.generatedNote.deleteMany({
          where: { id: { in: ids } },
        });
        deletedCount = noteResult.count;
        break;
      case 'posts':
        const postResult = await prisma.post.deleteMany({
          where: { id: { in: ids } },
        });
        deletedCount = postResult.count;
        break;
      case 'documentTasks':
        const taskResult = await prisma.documentTask.deleteMany({
          where: { id: { in: ids } },
        });
        deletedCount = taskResult.count;
        break;
      default:
        res.status(400).json({
          success: false,
          error: '不支持的数据类型',
        });
        return;
    }
    
    res.json({
      success: true,
      data: {
        deletedCount,
      },
      message: `已删除 ${deletedCount} 条数据`,
    });
  } catch (error) {
    console.error('Batch delete data error:', error);
    res.status(500).json({
      success: false,
      error: '批量删除失败',
    });
  }
};
