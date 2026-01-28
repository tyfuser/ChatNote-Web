import { Request, Response } from 'express';
import { body } from 'express-validator';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/database.js';
import { generateToken } from '../utils/jwt.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { config } from '../config/env.js';
import { 
  validateInviteCode, 
  useInviteCode, 
  getAvailableApiKey, 
  assignApiKeyToUser 
} from '../services/apiQuotaService.js';

// Validation rules
export const registerValidation = [
  body('email').isEmail().withMessage('请输入有效的邮箱地址'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('密码至少需要6个字符'),
  body('name').trim().notEmpty().withMessage('请输入用户名'),
  body('inviteCode').optional().trim(),
];

export const loginValidation = [
  body('email').isEmail().withMessage('请输入有效的邮箱地址'),
  body('password').notEmpty().withMessage('请输入密码'),
];

/**
 * Register new user
 * POST /api/auth/register
 */
export const register = asyncHandler(async (req: Request, res: Response) => {
  const { email, password, name, inviteCode } = req.body;
  
  // Check if user already exists
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return sendError(res, '该邮箱已被注册', 409);
  }
  
  // Validate invite code if provided
  let validatedInviteCode = null;
  let isBetaUser = false;
  
  if (inviteCode) {
    const validation = await validateInviteCode(inviteCode);
    if (!validation.valid) {
      return sendError(res, validation.error || '无效的内测码', 400);
    }
    validatedInviteCode = validation.inviteCode;
    isBetaUser = true;
  }
  
  // Hash password
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);
  
  // Create user
  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      name,
      isBetaUser,
      inviteCodeId: validatedInviteCode?.id,
      // 继承内测码的模型限制
      allowedModels: validatedInviteCode?.allowedModels || [],
    },
    select: {
      id: true,
      email: true,
      name: true,
      avatar: true,
      isBetaUser: true,
      allowedModels: true,
      createdAt: true,
    },
  });
  
  // If beta user, use invite code and assign API key
  let apiAssigned = false;
  if (validatedInviteCode) {
    await useInviteCode(validatedInviteCode.id);
    
    // Try to assign an API key
    const availableKey = await getAvailableApiKey();
    if (availableKey) {
      await assignApiKeyToUser(user.id, availableKey.id);
      apiAssigned = true;
    }
  }
  
  // Generate token
  const token = generateToken(user.id, user.email);
  
  sendSuccess(res, { 
    user, 
    token,
    betaInfo: isBetaUser ? {
      isBetaUser: true,
      apiAssigned,
      message: apiAssigned 
        ? '恭喜！您已成为内测用户，已自动分配 AI API 密钥。'
        : '您已成为内测用户，但暂无可用的 API 密钥，请稍后再试。',
    } : null,
  }, 201);
});

/**
 * Login user
 * POST /api/auth/login
 */
export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  
  // Find user
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.password) {
    return sendError(res, '邮箱或密码错误', 401);
  }
  
  // Verify password
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    return sendError(res, '邮箱或密码错误', 401);
  }
  
  // Generate token
  const token = generateToken(user.id, user.email);
  
  sendSuccess(res, {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      createdAt: user.createdAt,
    },
    token,
  });
});

/**
 * Get current user profile
 * GET /api/auth/me
 */
export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      name: true,
      avatar: true,
      bio: true,
      createdAt: true,
      lastSyncAt: true,
      _count: {
        select: {
          conversations: true,
          cards: true,
          categories: true,
        },
      },
    },
  });
  
  if (!user) {
    return sendError(res, '用户不存在', 404);
  }
  
  sendSuccess(res, user);
});

/**
 * Update user profile
 * PUT /api/auth/me
 */
export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const { name, avatar, bio } = req.body;
  
  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      ...(name && { name }),
      ...(avatar !== undefined && { avatar }),
      ...(bio !== undefined && { bio }),
    },
    select: {
      id: true,
      email: true,
      name: true,
      avatar: true,
      bio: true,
      createdAt: true,
    },
  });
  
  sendSuccess(res, user);
});

/**
 * OAuth callback handler - generates token and redirects to frontend
 */
export const oauthCallback = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    return res.redirect(`${config.frontendUrl}/auth/error?message=认证失败`);
  }
  
  const token = generateToken(req.user.id, req.user.email);
  
  // Redirect to frontend with token
  res.redirect(`${config.frontendUrl}/auth/callback?token=${token}`);
});

/**
 * Refresh token
 * POST /api/auth/refresh
 */
export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;
  const token = generateToken(user.id, user.email);
  
  sendSuccess(res, { token });
});

/**
 * Get user's API status (for beta users)
 * GET /api/auth/api-status
 */
export const getApiStatus = asyncHandler(async (req: Request, res: Response) => {
  const { getUserApiStatus } = await import('../services/apiQuotaService.js');
  
  const status = await getUserApiStatus(req.user!.id);
  
  if (!status) {
    return sendError(res, '用户不存在', 404);
  }
  
  sendSuccess(res, status);
});

/**
 * Request API key switch (when quota exceeded)
 * POST /api/auth/switch-api
 */
export const requestApiSwitch = asyncHandler(async (req: Request, res: Response) => {
  const { switchApiKey } = await import('../services/apiQuotaService.js');
  
  const result = await switchApiKey(req.user!.id, 'user_request');
  
  if (!result.success) {
    return sendError(res, result.message, 400);
  }
  
  sendSuccess(res, { 
    message: result.message,
    switched: result.newKey,
  });
});
