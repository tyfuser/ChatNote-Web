/**
 * 微信小程序登录控制器
 * 
 * @author 小华同学 ai
 * @created 2026-01-28
 */

import { Request, Response } from 'express';
import { body } from 'express-validator';
import axios from 'axios';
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

// 微信 API 接口地址
const WECHAT_API = 'https://api.weixin.qq.com/sns/jscode2session';

// 微信配置（从环境变量获取）
const WECHAT_APPID = process.env.WECHAT_APPID || '';
const WECHAT_SECRET = process.env.WECHAT_SECRET || '';

// 验证规则
export const wechatLoginValidation = [
  body('code').notEmpty().withMessage('微信登录 code 不能为空'),
  body('userInfo').optional().isObject().withMessage('用户信息格式错误'),
  body('inviteCode').optional().trim(),
];

export const bindWechatValidation = [
  body('code').notEmpty().withMessage('微信登录 code 不能为空'),
];

export const phoneLoginValidation = [
  body('code').notEmpty().withMessage('微信登录 code 不能为空'),
  body('phoneCode').notEmpty().withMessage('手机号授权 code 不能为空'),
];

/**
 * 微信登录接口
 * 
 * 小程序流程：
 * 1. 小程序调用 wx.login() 获取临时登录凭证 code
 * 2. 小程序将 code 发送到后端
 * 3. 后端使用 code 向微信服务器换取 openid 和 session_key
 * 4. 后端查找或创建用户，返回 JWT token
 * 
 * POST /api/auth/wechat
 */
export const wechatLogin = asyncHandler(async (req: Request, res: Response) => {
  const { code, userInfo, inviteCode } = req.body;

  // 检查微信配置
  if (!WECHAT_APPID || !WECHAT_SECRET) {
    return sendError(res, '微信登录未配置', 500);
  }

  try {
    // 调用微信 API 获取 openid
    const wxResponse = await axios.get(WECHAT_API, {
      params: {
        appid: WECHAT_APPID,
        secret: WECHAT_SECRET,
        js_code: code,
        grant_type: 'authorization_code',
      },
    });

    const { openid, session_key, unionid, errcode, errmsg } = wxResponse.data;

    // 检查微信 API 返回
    if (errcode) {
      console.error('[WechatAuth] 微信 API 错误:', errcode, errmsg);
      return sendError(res, `微信登录失败: ${errmsg}`, 400);
    }

    if (!openid) {
      return sendError(res, '获取微信用户信息失败', 400);
    }

    // 查找已存在的用户
    let user = await prisma.user.findUnique({
      where: { wechatOpenId: openid },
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

    let isNewUser = false;

    if (!user) {
      // 新用户注册
      isNewUser = true;

      // 验证内测码（如果提供）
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

      // 生成默认用户名和邮箱
      const defaultName = userInfo?.nickName || `微信用户_${openid.slice(-6)}`;
      const defaultEmail = `wx_${openid.slice(0, 16)}@wechat.placeholder`;

      // 创建新用户
      user = await prisma.user.create({
        data: {
          email: defaultEmail,
          name: defaultName,
          avatar: userInfo?.avatarUrl || null,
          wechatOpenId: openid,
          wechatUnionId: unionid || null,
          isBetaUser,
          inviteCodeId: validatedInviteCode?.id,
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

      // 使用内测码并分配 API Key
      let apiAssigned = false;
      if (validatedInviteCode) {
        await useInviteCode(validatedInviteCode.id);

        const availableKey = await getAvailableApiKey();
        if (availableKey) {
          await assignApiKeyToUser(user.id, availableKey.id);
          apiAssigned = true;
        }
      }

      // 生成 token
      const token = generateToken(user.id, user.email);

      return sendSuccess(res, {
        user,
        token,
        isNewUser: true,
        betaInfo: isBetaUser ? {
          isBetaUser: true,
          apiAssigned,
          message: apiAssigned
            ? '恭喜！您已成为内测用户，已自动分配 AI API 密钥。'
            : '您已成为内测用户，但暂无可用的 API 密钥，请稍后再试。',
        } : null,
      }, 201);
    }

    // 更新用户信息（如果有新的微信用户信息）
    if (userInfo && (userInfo.nickName || userInfo.avatarUrl)) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          ...(userInfo.nickName && { name: userInfo.nickName }),
          ...(userInfo.avatarUrl && { avatar: userInfo.avatarUrl }),
          ...(unionid && { wechatUnionId: unionid }),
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
    }

    // 生成 token
    const token = generateToken(user.id, user.email);

    sendSuccess(res, {
      user,
      token,
      isNewUser: false,
    });

  } catch (error) {
    console.error('[WechatAuth] 登录错误:', error);
    return sendError(res, '微信登录失败，请重试', 500);
  }
});

/**
 * 绑定微信到已有账号
 * 
 * 用户已登录的情况下，绑定微信账号
 * 
 * POST /api/auth/bindWechat
 */
export const bindWechat = asyncHandler(async (req: Request, res: Response) => {
  const { code } = req.body;
  const userId = req.user!.id;

  // 检查微信配置
  if (!WECHAT_APPID || !WECHAT_SECRET) {
    return sendError(res, '微信登录未配置', 500);
  }

  try {
    // 调用微信 API 获取 openid
    const wxResponse = await axios.get(WECHAT_API, {
      params: {
        appid: WECHAT_APPID,
        secret: WECHAT_SECRET,
        js_code: code,
        grant_type: 'authorization_code',
      },
    });

    const { openid, unionid, errcode, errmsg } = wxResponse.data;

    if (errcode) {
      return sendError(res, `微信绑定失败: ${errmsg}`, 400);
    }

    if (!openid) {
      return sendError(res, '获取微信用户信息失败', 400);
    }

    // 检查该微信是否已绑定其他账号
    const existingUser = await prisma.user.findUnique({
      where: { wechatOpenId: openid },
    });

    if (existingUser && existingUser.id !== userId) {
      return sendError(res, '该微信已绑定其他账号', 409);
    }

    // 绑定微信
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        wechatOpenId: openid,
        wechatUnionId: unionid || null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatar: true,
        wechatOpenId: true,
        createdAt: true,
      },
    });

    sendSuccess(res, {
      message: '微信绑定成功',
      user,
    });

  } catch (error) {
    console.error('[WechatAuth] 绑定错误:', error);
    return sendError(res, '微信绑定失败，请重试', 500);
  }
});

/**
 * 解绑微信账号
 * 
 * POST /api/auth/unbindWechat
 */
export const unbindWechat = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;

  // 检查用户是否有其他登录方式
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      password: true,
      githubId: true,
      googleId: true,
      wechatOpenId: true,
    },
  });

  if (!user) {
    return sendError(res, '用户不存在', 404);
  }

  if (!user.wechatOpenId) {
    return sendError(res, '未绑定微信账号', 400);
  }

  // 检查是否有其他登录方式
  const hasOtherLogin = user.password || user.githubId || user.googleId;
  if (!hasOtherLogin) {
    return sendError(res, '微信是唯一登录方式，无法解绑', 400);
  }

  // 解绑微信
  await prisma.user.update({
    where: { id: userId },
    data: {
      wechatOpenId: null,
      wechatUnionId: null,
    },
  });

  sendSuccess(res, { message: '微信解绑成功' });
});

/**
 * 检查微信配置状态
 * 
 * GET /api/auth/wechat/status
 */
export const getWechatStatus = asyncHandler(async (req: Request, res: Response) => {
  const isConfigured = !!(WECHAT_APPID && WECHAT_SECRET);
  
  sendSuccess(res, {
    enabled: isConfigured,
    message: isConfigured ? '微信登录已配置' : '微信登录未配置',
  });
});
