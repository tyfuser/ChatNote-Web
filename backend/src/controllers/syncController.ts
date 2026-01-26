import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError } from '../utils/response.js';

interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
  };
}

/**
 * 获取同步状态
 */
export const getSyncStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;

    const [conversationCount, categoryCount] = await Promise.all([
      prisma.conversation.count({ where: { userId } }),
      prisma.category.count({ where: { userId } }),
    ]);

    sendSuccess(res, {
      conversationCount,
      categoryCount,
      lastSyncAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 完整同步 - 获取用户所有数据（包括 AI 设置）
 */
export const fullSync = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;

    const [categories, conversations, user] = await Promise.all([
      prisma.category.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.conversation.findMany({
        where: { userId },
        include: {
          messages: {
            orderBy: { timestamp: 'asc' },
          },
          category: true,
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { aiSettings: true },
      }),
    ]);

    sendSuccess(res, {
      categories,
      conversations,
      aiSettings: user?.aiSettings || null,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 增量同步 - 获取指定时间后更新的数据
 */
export const incrementalSync = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const since = req.query.since ? new Date(Number(req.query.since)) : new Date(0);

    const [categories, conversations] = await Promise.all([
      prisma.category.findMany({
        where: {
          userId,
          updatedAt: { gte: since },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.conversation.findMany({
        where: {
          userId,
          updatedAt: { gte: since },
        },
        include: {
          messages: {
            orderBy: { timestamp: 'asc' },
          },
          category: true,
        },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    sendSuccess(res, {
      categories,
      conversations,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 同步单个对话（创建或更新）
 */
export const syncConversation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { id, platform, title, note, categoryId, messages, createdAt, updatedAt } = req.body;

    // 查找是否存在
    const existing = await prisma.conversation.findFirst({
      where: { id, userId },
    });

    let conversation;

    if (existing) {
      // 更新
      conversation = await prisma.conversation.update({
        where: { id },
        data: {
          title,
          note,
          platform,
          categoryId: categoryId || null,
          updatedAt: updatedAt ? new Date(updatedAt) : new Date(),
        },
        include: {
          messages: true,
          category: true,
        },
      });

      // 更新消息
      if (messages && messages.length > 0) {
        // 删除旧消息
        await prisma.message.deleteMany({
          where: { conversationId: id },
        });

        // 创建新消息
        await prisma.message.createMany({
          data: messages.map((m: any, index: number) => ({
            conversationId: id,
            role: m.role,
            content: m.content || '',
            timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
          })),
        });

        // 重新获取包含消息的对话
        conversation = await prisma.conversation.findUnique({
          where: { id },
          include: {
            messages: {
              orderBy: { timestamp: 'asc' },
            },
            category: true,
          },
        });
      }
    } else {
      // 创建新对话
      conversation = await prisma.conversation.create({
        data: {
          id, // 使用插件提供的 ID
          userId,
          title,
          note: note || '',
          platform: platform || 'other',
          categoryId: categoryId || null,
          createdAt: createdAt ? new Date(createdAt) : new Date(),
          updatedAt: updatedAt ? new Date(updatedAt) : new Date(),
          messages: messages?.length > 0 ? {
            create: messages.map((m: any) => ({
              role: m.role,
              content: m.content || '',
              timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
            })),
          } : undefined,
        },
        include: {
          messages: {
            orderBy: { timestamp: 'asc' },
          },
          category: true,
        },
      });
    }

    sendSuccess(res, conversation, 200);
  } catch (err) {
    next(err);
  }
};

/**
 * 批量同步对话
 */
export const syncConversations = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { conversations } = req.body;

    if (!conversations || !Array.isArray(conversations)) {
      return sendError(res, '请提供对话列表', 400);
    }

    let synced = 0;

    for (const conv of conversations) {
      try {
        const { id, platform, title, note, categoryId, messages, createdAt, updatedAt } = conv;

        // 查找或创建
        const existing = await prisma.conversation.findFirst({
          where: { id, userId },
        });

        if (existing) {
          // 仅在本地数据更新时才更新服务器数据
          const serverUpdatedAt = existing.updatedAt.getTime();
          const localUpdatedAt = updatedAt || Date.now();

          if (localUpdatedAt > serverUpdatedAt) {
            await prisma.conversation.update({
              where: { id },
              data: {
                title,
                note,
                platform,
                categoryId: categoryId || null,
                updatedAt: new Date(localUpdatedAt),
              },
            });

            // 更新消息
            if (messages && messages.length > 0) {
              await prisma.message.deleteMany({
                where: { conversationId: id },
              });

              await prisma.message.createMany({
                data: messages.map((m: any) => ({
                  conversationId: id,
                  role: m.role,
                  content: m.content || '',
                  timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
                })),
              });
            }
          }
        } else {
          // 创建新对话
          await prisma.conversation.create({
            data: {
              id,
              userId,
              title,
              note: note || '',
              platform: platform || 'other',
              categoryId: categoryId || null,
              createdAt: createdAt ? new Date(createdAt) : new Date(),
              updatedAt: updatedAt ? new Date(updatedAt) : new Date(),
              messages: messages?.length > 0 ? {
                create: messages.map((m: any) => ({
                  role: m.role,
                  content: m.content || '',
                  timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
                })),
              } : undefined,
            },
          });
        }

        synced++;
      } catch (convError) {
        console.error(`Failed to sync conversation ${conv.id}:`, convError);
        // 继续处理其他对话
      }
    }

    sendSuccess(res, { synced });
  } catch (err) {
    next(err);
  }
};
