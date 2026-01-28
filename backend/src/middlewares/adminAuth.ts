import { Request, Response, NextFunction } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config/env.js';

export interface AdminJwtPayload {
  sub: string;  // 'admin'
  role: 'admin';
  iat?: number;
  exp?: number;
}

export interface AdminAuthenticatedRequest extends Request {
  admin: {
    username: string;
    role: 'admin';
  };
}

/**
 * Generate admin JWT token
 */
export function generateAdminToken(): string {
  const payload: AdminJwtPayload = {
    sub: 'admin',
    role: 'admin',
  };
  
  const options: SignOptions = {
    expiresIn: '24h', // Admin token expires in 24 hours
  };
  
  return jwt.sign(payload, config.jwt.secret + '_admin', options);
}

/**
 * Verify admin JWT token
 */
export function verifyAdminToken(token: string): AdminJwtPayload | null {
  try {
    return jwt.verify(token, config.jwt.secret + '_admin') as AdminJwtPayload;
  } catch {
    return null;
  }
}

/**
 * Validate admin credentials
 */
export function validateAdminCredentials(username: string, password: string): boolean {
  return username === config.admin.username && password === config.admin.password;
}

/**
 * Admin authentication middleware
 */
export const adminAuth = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: '未授权，请先登录管理后台',
    });
    return;
  }
  
  const token = authHeader.substring(7);
  const payload = verifyAdminToken(token);
  
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({
      success: false,
      error: '无效的管理员令牌',
    });
    return;
  }
  
  (req as AdminAuthenticatedRequest).admin = {
    username: config.admin.username,
    role: 'admin',
  };
  
  next();
};
