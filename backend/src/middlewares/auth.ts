import { Request, Response, NextFunction } from 'express';
import passport from 'passport';
import { User } from '@prisma/client';

// Extend Express Request type
declare global {
  namespace Express {
    interface User extends Omit<import('@prisma/client').User, 'password'> {}
  }
}

export interface AuthenticatedRequest extends Request {
  user: Express.User;
}

/**
 * JWT authentication middleware
 */
export const authenticate = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  passport.authenticate(
    'jwt',
    { session: false },
    (err: Error | null, user: User | false) => {
      if (err) {
        return next(err);
      }
      
      if (!user) {
        res.status(401).json({
          success: false,
          error: '未授权，请先登录',
        });
        return;
      }
      
      req.user = user;
      next();
    }
  )(req, res, next);
};

/**
 * Optional authentication - doesn't fail if no token
 */
export const optionalAuth = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  passport.authenticate(
    'jwt',
    { session: false },
    (err: Error | null, user: User | false) => {
      if (err) {
        return next(err);
      }
      
      if (user) {
        req.user = user;
      }
      
      next();
    }
  )(req, res, next);
};
