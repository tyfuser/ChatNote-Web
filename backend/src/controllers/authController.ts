import { Request, Response } from 'express';
import { body } from 'express-validator';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/database.js';
import { generateToken } from '../utils/jwt.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { config } from '../config/env.js';

// Validation rules
export const registerValidation = [
  body('email').isEmail().withMessage('请输入有效的邮箱地址'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('密码至少需要6个字符'),
  body('name').trim().notEmpty().withMessage('请输入用户名'),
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
  const { email, password, name } = req.body;
  
  // Check if user already exists
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return sendError(res, '该邮箱已被注册', 409);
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
    },
    select: {
      id: true,
      email: true,
      name: true,
      avatar: true,
      createdAt: true,
    },
  });
  
  // Generate token
  const token = generateToken(user.id, user.email);
  
  sendSuccess(res, { user, token }, 201);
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
