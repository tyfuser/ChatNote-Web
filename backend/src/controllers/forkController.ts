import { Request, Response } from 'express';
import { prisma } from '../config/database.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { asyncHandler } from '../middlewares/errorHandler.js';

/**
 * Fork a mindmap (GeneratedNote) from a post
 * POST /api/posts/:postId/fork/note/:noteId
 */
export const forkNote = asyncHandler(async (req: Request, res: Response) => {
  const { postId, noteId } = req.params;
  const { categoryId } = req.body; // Target category for the forked note
  const userId = req.user!.id;
  
  // Check if post exists and allows forking
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: {
      embeddedNotes: {
        where: { generatedNoteId: noteId },
      },
    },
  });
  
  if (!post) {
    return sendError(res, '帖子不存在', 404);
  }
  
  if (!post.allowFork) {
    return sendError(res, '此帖子不允许复制内容', 403);
  }
  
  if (post.embeddedNotes.length === 0) {
    return sendError(res, '该思维导图不属于此帖子', 400);
  }
  
  // Get the original note
  const originalNote = await prisma.generatedNote.findUnique({
    where: { id: noteId },
    include: {
      cards: true,
    },
  });
  
  if (!originalNote) {
    return sendError(res, '思维导图不存在', 404);
  }
  
  // Check if user already forked this
  const existingFork = await prisma.fork.findFirst({
    where: {
      userId,
      sourceType: 'note',
      sourceId: noteId,
    },
  });
  
  if (existingFork) {
    return sendError(res, '您已经复制过此思维导图', 400);
  }
  
  // If categoryId not provided, try to find or create a matching category
  let targetCategoryId = categoryId;
  if (!targetCategoryId) {
    // Try to find a category with the same name
    let category = await prisma.category.findFirst({
      where: { userId, name: originalNote.categoryName },
    });
    
    if (!category) {
      // Create a new category
      category = await prisma.category.create({
        data: {
          name: originalNote.categoryName,
          color: '#6366f1', // Default color
          userId,
        },
      });
    }
    
    targetCategoryId = category.id;
  }
  
  // Verify user owns the target category
  const targetCategory = await prisma.category.findFirst({
    where: { id: targetCategoryId, userId },
  });
  
  if (!targetCategory) {
    return sendError(res, '目标分区不存在', 404);
  }
  
  // Create the forked note
  const forkedNote = await prisma.generatedNote.create({
    data: {
      categoryId: targetCategoryId,
      categoryName: targetCategory.name,
      markdown: originalNote.markdown,
      conversationCount: originalNote.conversationCount,
      provider: originalNote.provider,
      model: originalNote.model,
      userId,
    },
  });
  
  // Optionally fork associated cards
  if (originalNote.cards.length > 0) {
    const cardData = originalNote.cards.map(card => ({
      front: card.front,
      back: card.back,
      userId,
      categoryId: targetCategoryId,
      sourceType: 'generated',
      generatedNoteId: forkedNote.id,
      order: card.order,
    }));
    
    await prisma.knowledgeCard.createMany({
      data: cardData,
    });
  }
  
  // Record the fork
  await prisma.fork.create({
    data: {
      sourceType: 'note',
      sourceId: noteId,
      targetId: forkedNote.id,
      userId,
      sourcePostId: postId,
    },
  });
  
  // Increment fork count on post
  await prisma.post.update({
    where: { id: postId },
    data: { forkCount: { increment: 1 } },
  });
  
  sendSuccess(res, {
    message: '思维导图已复制到您的账户',
    noteId: forkedNote.id,
    categoryId: targetCategoryId,
  }, 201);
});

/**
 * Fork a knowledge card from a post
 * POST /api/posts/:postId/fork/card/:cardId
 */
export const forkCard = asyncHandler(async (req: Request, res: Response) => {
  const { postId, cardId } = req.params;
  const { categoryId } = req.body; // Optional target category
  const userId = req.user!.id;
  
  // Check if post exists and allows forking
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: {
      embeddedCards: {
        where: { cardId },
      },
    },
  });
  
  if (!post) {
    return sendError(res, '帖子不存在', 404);
  }
  
  if (!post.allowFork) {
    return sendError(res, '此帖子不允许复制内容', 403);
  }
  
  if (post.embeddedCards.length === 0) {
    return sendError(res, '该知识卡片不属于此帖子', 400);
  }
  
  // Get the original card
  const originalCard = await prisma.knowledgeCard.findUnique({
    where: { id: cardId },
  });
  
  if (!originalCard) {
    return sendError(res, '知识卡片不存在', 404);
  }
  
  // Check if user already forked this
  const existingFork = await prisma.fork.findFirst({
    where: {
      userId,
      sourceType: 'card',
      sourceId: cardId,
    },
  });
  
  if (existingFork) {
    return sendError(res, '您已经复制过此知识卡片', 400);
  }
  
  // Verify target category if provided
  let targetCategoryId = categoryId || null;
  if (targetCategoryId) {
    const targetCategory = await prisma.category.findFirst({
      where: { id: targetCategoryId, userId },
    });
    
    if (!targetCategory) {
      return sendError(res, '目标分区不存在', 404);
    }
  }
  
  // Create the forked card
  const forkedCard = await prisma.knowledgeCard.create({
    data: {
      front: originalCard.front,
      back: originalCard.back,
      userId,
      categoryId: targetCategoryId,
      sourceType: 'manual',
    },
  });
  
  // Record the fork
  await prisma.fork.create({
    data: {
      sourceType: 'card',
      sourceId: cardId,
      targetId: forkedCard.id,
      userId,
      sourcePostId: postId,
    },
  });
  
  // Increment fork count on post
  await prisma.post.update({
    where: { id: postId },
    data: { forkCount: { increment: 1 } },
  });
  
  sendSuccess(res, {
    message: '知识卡片已复制到您的账户',
    cardId: forkedCard.id,
  }, 201);
});

/**
 * Fork a category (with all its conversations) from a post
 * POST /api/posts/:postId/fork/category/:categoryId
 */
export const forkCategory = asyncHandler(async (req: Request, res: Response) => {
  const { postId, categoryId: sourceCategoryId } = req.params;
  const { targetCategoryId } = req.body;
  const userId = req.user!.id;
  
  // Check if post exists and allows forking
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: {
      embeddedCategories: {
        where: { 
          categoryId: sourceCategoryId === 'uncategorized' ? null : sourceCategoryId 
        },
      },
    },
  });
  
  if (!post) {
    return sendError(res, '帖子不存在', 404);
  }
  
  if (!post.allowFork) {
    return sendError(res, '此帖子不允许复制内容', 403);
  }
  
  if (post.embeddedCategories.length === 0) {
    return sendError(res, '该分区不属于此帖子', 400);
  }
  
  // Check if user already forked this category
  const existingFork = await prisma.fork.findFirst({
    where: {
      userId,
      sourceType: 'category',
      sourceId: sourceCategoryId === 'uncategorized' ? 'uncategorized' : sourceCategoryId,
    },
  });
  
  if (existingFork) {
    return sendError(res, '您已经复制过此分区', 400);
  }
  
  // Get conversations from the source category
  const isUncategorized = sourceCategoryId === 'uncategorized';
  const sourceUserId = post.userId;
  
  const conversations = await prisma.conversation.findMany({
    where: isUncategorized 
      ? { userId: sourceUserId, categoryId: null }
      : { userId: sourceUserId, categoryId: sourceCategoryId },
    include: { messages: true },
    take: 100, // Limit for safety
  });
  
  if (conversations.length === 0) {
    return sendError(res, '该分区没有对话可复制', 400);
  }
  
  // Determine or create target category
  let finalTargetCategoryId = targetCategoryId;
  let targetCategoryName = '导入的对话';
  
  if (!finalTargetCategoryId) {
    if (isUncategorized) {
      // Create a new category for uncategorized conversations
      const newCategory = await prisma.category.create({
        data: {
          name: '导入的对话',
          color: '#9CA3AF',
          userId,
        },
      });
      finalTargetCategoryId = newCategory.id;
      targetCategoryName = newCategory.name;
    } else {
      // Get source category name
      const sourceCategory = await prisma.category.findUnique({
        where: { id: sourceCategoryId },
      });
      
      if (sourceCategory) {
        // Try to find or create a category with the same name
        let category = await prisma.category.findFirst({
          where: { userId, name: sourceCategory.name },
        });
        
        if (!category) {
          category = await prisma.category.create({
            data: {
              name: sourceCategory.name,
              color: sourceCategory.color,
              description: sourceCategory.description,
              userId,
            },
          });
        }
        
        finalTargetCategoryId = category.id;
        targetCategoryName = category.name;
      }
    }
  } else {
    // Verify user owns the target category
    const targetCategory = await prisma.category.findFirst({
      where: { id: finalTargetCategoryId, userId },
    });
    
    if (!targetCategory) {
      return sendError(res, '目标分区不存在', 404);
    }
    targetCategoryName = targetCategory.name;
  }
  
  // Copy conversations
  let copiedCount = 0;
  for (const conv of conversations) {
    const newConv = await prisma.conversation.create({
      data: {
        platform: conv.platform,
        title: conv.title,
        note: conv.note,
        userId,
        categoryId: finalTargetCategoryId,
        messages: {
          create: conv.messages.map(msg => ({
            role: msg.role,
            content: msg.content,
            timestamp: msg.timestamp,
            parts: msg.parts as any,
          })),
        },
      },
    });
    copiedCount++;
  }
  
  // Record the fork
  await prisma.fork.create({
    data: {
      sourceType: 'category',
      sourceId: sourceCategoryId === 'uncategorized' ? 'uncategorized' : sourceCategoryId,
      targetId: finalTargetCategoryId!,
      userId,
      sourcePostId: postId,
    },
  });
  
  // Increment fork count on post
  await prisma.post.update({
    where: { id: postId },
    data: { forkCount: { increment: 1 } },
  });
  
  sendSuccess(res, {
    message: `已复制 ${copiedCount} 个对话到分区 "${targetCategoryName}"`,
    categoryId: finalTargetCategoryId,
    conversationCount: copiedCount,
  }, 201);
});

/**
 * Batch fork multiple items from a post
 * POST /api/posts/:postId/fork
 */
export const batchFork = asyncHandler(async (req: Request, res: Response) => {
  const { postId } = req.params;
  const { noteIds, cardIds, categoryIds, categoryId } = req.body;
  const userId = req.user!.id;
  
  // Check if post exists and allows forking
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: {
      embeddedNotes: true,
      embeddedCards: true,
      embeddedCategories: true,
    },
  });
  
  if (!post) {
    return sendError(res, '帖子不存在', 404);
  }
  
  if (!post.allowFork) {
    return sendError(res, '此帖子不允许复制内容', 403);
  }
  
  const results = {
    notes: [] as string[],
    cards: [] as string[],
    categories: [] as string[],
    errors: [] as string[],
  };
  
  // Verify target category if provided
  let targetCategoryId = categoryId || null;
  if (targetCategoryId) {
    const targetCategory = await prisma.category.findFirst({
      where: { id: targetCategoryId, userId },
    });
    
    if (!targetCategory) {
      return sendError(res, '目标分区不存在', 404);
    }
  }
  
  // Fork notes
  if (noteIds?.length > 0) {
    const validNoteIds = post.embeddedNotes.map(n => n.generatedNoteId);
    
    for (const noteId of noteIds) {
      if (!validNoteIds.includes(noteId)) {
        results.errors.push(`思维导图 ${noteId} 不属于此帖子`);
        continue;
      }
      
      // Check if already forked
      const existingFork = await prisma.fork.findFirst({
        where: { userId, sourceType: 'note', sourceId: noteId },
      });
      
      if (existingFork) {
        results.errors.push(`思维导图 ${noteId} 已经复制过`);
        continue;
      }
      
      const originalNote = await prisma.generatedNote.findUnique({
        where: { id: noteId },
        include: { cards: true },
      });
      
      if (!originalNote) continue;
      
      // Determine target category
      let noteCategoryId = targetCategoryId;
      if (!noteCategoryId) {
        let category = await prisma.category.findFirst({
          where: { userId, name: originalNote.categoryName },
        });
        
        if (!category) {
          category = await prisma.category.create({
            data: { name: originalNote.categoryName, color: '#6366f1', userId },
          });
        }
        noteCategoryId = category.id;
      }
      
      const forkedNote = await prisma.generatedNote.create({
        data: {
          categoryId: noteCategoryId!,
          categoryName: originalNote.categoryName,
          markdown: originalNote.markdown,
          conversationCount: originalNote.conversationCount,
          provider: originalNote.provider,
          model: originalNote.model,
          userId,
        },
      });
      
      // Fork cards
      if (originalNote.cards.length > 0) {
        await prisma.knowledgeCard.createMany({
          data: originalNote.cards.map(card => ({
            front: card.front,
            back: card.back,
            userId,
            categoryId: noteCategoryId,
            sourceType: 'generated',
            generatedNoteId: forkedNote.id,
            order: card.order,
          })),
        });
      }
      
      await prisma.fork.create({
        data: { sourceType: 'note', sourceId: noteId, targetId: forkedNote.id, userId, sourcePostId: postId },
      });
      
      results.notes.push(forkedNote.id);
    }
  }
  
  // Fork cards
  if (cardIds?.length > 0) {
    const validCardIds = post.embeddedCards.map(c => c.cardId);
    
    for (const cardId of cardIds) {
      if (!validCardIds.includes(cardId)) {
        results.errors.push(`知识卡片 ${cardId} 不属于此帖子`);
        continue;
      }
      
      const existingFork = await prisma.fork.findFirst({
        where: { userId, sourceType: 'card', sourceId: cardId },
      });
      
      if (existingFork) {
        results.errors.push(`知识卡片 ${cardId} 已经复制过`);
        continue;
      }
      
      const originalCard = await prisma.knowledgeCard.findUnique({
        where: { id: cardId },
      });
      
      if (!originalCard) continue;
      
      const forkedCard = await prisma.knowledgeCard.create({
        data: {
          front: originalCard.front,
          back: originalCard.back,
          userId,
          categoryId: targetCategoryId,
          sourceType: 'manual',
        },
      });
      
      await prisma.fork.create({
        data: { sourceType: 'card', sourceId: cardId, targetId: forkedCard.id, userId, sourcePostId: postId },
      });
      
      results.cards.push(forkedCard.id);
    }
  }
  
  // Fork categories
  if (categoryIds?.length > 0) {
    const validCategoryIds = post.embeddedCategories.map(c => c.categoryId === null ? 'uncategorized' : c.categoryId);
    
    for (const catId of categoryIds) {
      const normalizedCatId = catId === null ? 'uncategorized' : catId;
      
      if (!validCategoryIds.includes(normalizedCatId)) {
        results.errors.push(`分区 ${normalizedCatId} 不属于此帖子`);
        continue;
      }
      
      const existingFork = await prisma.fork.findFirst({
        where: { userId, sourceType: 'category', sourceId: normalizedCatId },
      });
      
      if (existingFork) {
        results.errors.push(`分区 ${normalizedCatId} 已经复制过`);
        continue;
      }
      
      // Get conversations from the source category
      const isUncategorized = normalizedCatId === 'uncategorized';
      const sourceUserId = post.userId;
      
      const conversations = await prisma.conversation.findMany({
        where: isUncategorized 
          ? { userId: sourceUserId, categoryId: null }
          : { userId: sourceUserId, categoryId: normalizedCatId },
        include: { messages: true },
        take: 100,
      });
      
      if (conversations.length === 0) {
        results.errors.push(`分区 ${normalizedCatId} 没有对话可复制`);
        continue;
      }
      
      // Determine or create target category
      let finalTargetCategoryId = targetCategoryId;
      
      if (!finalTargetCategoryId) {
        if (isUncategorized) {
          const newCategory = await prisma.category.create({
            data: { name: '导入的对话', color: '#9CA3AF', userId },
          });
          finalTargetCategoryId = newCategory.id;
        } else {
          const sourceCategory = await prisma.category.findUnique({
            where: { id: normalizedCatId },
          });
          
          if (sourceCategory) {
            let category = await prisma.category.findFirst({
              where: { userId, name: sourceCategory.name },
            });
            
            if (!category) {
              category = await prisma.category.create({
                data: {
                  name: sourceCategory.name,
                  color: sourceCategory.color,
                  description: sourceCategory.description,
                  userId,
                },
              });
            }
            
            finalTargetCategoryId = category.id;
          }
        }
      }
      
      // Copy conversations
      for (const conv of conversations) {
        await prisma.conversation.create({
          data: {
            platform: conv.platform,
            title: conv.title,
            note: conv.note,
            userId,
            categoryId: finalTargetCategoryId,
            messages: {
              create: conv.messages.map(msg => ({
                role: msg.role,
                content: msg.content,
                timestamp: msg.timestamp,
                parts: msg.parts as any,
              })),
            },
          },
        });
      }
      
      await prisma.fork.create({
        data: { sourceType: 'category', sourceId: normalizedCatId, targetId: finalTargetCategoryId!, userId, sourcePostId: postId },
      });
      
      results.categories.push(finalTargetCategoryId!);
    }
  }
  
  // Update fork count
  const totalForked = results.notes.length + results.cards.length + results.categories.length;
  if (totalForked > 0) {
    await prisma.post.update({
      where: { id: postId },
      data: { forkCount: { increment: totalForked } },
    });
  }
  
  sendSuccess(res, {
    message: `成功复制 ${results.notes.length} 个思维导图、${results.cards.length} 个知识卡片和 ${results.categories.length} 个分区`,
    ...results,
  });
});

/**
 * Get user's fork history
 * GET /api/forks
 */
export const getMyForks = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  
  const where = { userId: req.user!.id };
  
  const [forks, total] = await Promise.all([
    prisma.fork.findMany({
      where,
      include: {
        sourcePost: {
          select: { id: true, title: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.fork.count({ where }),
  ]);
  
  sendSuccess(res, { data: forks, total, page, limit });
});
