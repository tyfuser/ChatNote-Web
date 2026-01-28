import { prisma } from '../config/database.js';

// AI Settings interface
interface AISettings {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  selectedModel?: string;
}

/**
 * Get the current active API assignment for a user
 */
export async function getActiveAssignment(userId: string) {
  return prisma.apiKeyAssignment.findFirst({
    where: {
      userId,
      isActive: true,
    },
    include: {
      apiKey: true,
    },
  });
}

/**
 * Get an available API key from the pool
 */
export async function getAvailableApiKey() {
  // Find an active, non-exhausted key with the least active assignments
  const keys = await prisma.apiKeyPool.findMany({
    where: {
      isActive: true,
      isExhausted: false,
    },
    include: {
      _count: {
        select: { assignments: { where: { isActive: true } } },
      },
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  if (keys.length === 0) {
    return null;
  }

  // Sort by number of active assignments (least first)
  keys.sort((a, b) => a._count.assignments - b._count.assignments);
  
  return keys[0];
}

/**
 * Assign an API key to a user
 */
export async function assignApiKeyToUser(userId: string, apiKeyId: string) {
  // First, deactivate any existing assignments
  await prisma.apiKeyAssignment.updateMany({
    where: {
      userId,
      isActive: true,
    },
    data: {
      isActive: false,
      switchedAt: new Date(),
      switchReason: 'new_assignment',
    },
  });

  // Create new assignment
  const assignment = await prisma.apiKeyAssignment.create({
    data: {
      userId,
      apiKeyId,
      isActive: true,
    },
    include: {
      apiKey: true,
    },
  });

  // Update user's AI settings
  // 使用存储在 ApiKeyPool 中的 defaultModel（API 验证时从厂商实时获取并存储）
  await updateUserAISettings(userId, assignment.apiKey.apiKey, assignment.apiKey.provider, assignment.apiKey.defaultModel);

  return assignment;
}

/**
 * Update user's AI settings with the assigned API key
 * 默认模型优先使用用户的 allowedModels 中的第一个（如果有限制的话）
 */
async function updateUserAISettings(userId: string, apiKey: string, provider: string, defaultModel?: string | null) {
  // 获取用户的模型限制
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { allowedModels: true },
  });
  
  // 确定默认模型：优先使用 allowedModels 中的第一个
  let selectedModel = defaultModel || undefined;
  if (user?.allowedModels && user.allowedModels.length > 0) {
    selectedModel = user.allowedModels[0];
  }
  
  const settings: AISettings = {
    provider,
    apiKey,
    selectedModel,
  };

  await prisma.user.update({
    where: { id: userId },
    data: {
      aiSettings: JSON.parse(JSON.stringify(settings)),
    },
  });
}

/**
 * Record API usage and check if quota exceeded
 * Returns true if usage was recorded successfully, false if quota exceeded
 */
export async function recordUsage(userId: string): Promise<{ success: boolean; needsSwitch: boolean; message?: string }> {
  const assignment = await getActiveAssignment(userId);
  
  if (!assignment) {
    return { success: false, needsSwitch: false, message: '没有分配的 API 密钥' };
  }

  // Check if we need to reset daily usage (new day)
  const now = new Date();
  const lastReset = new Date(assignment.lastResetAt);
  const isNewDay = now.toDateString() !== lastReset.toDateString();

  if (isNewDay) {
    // Reset daily usage
    await prisma.apiKeyAssignment.update({
      where: { id: assignment.id },
      data: {
        dailyUsage: 1,
        lastResetAt: now,
        lastUsedAt: now,
        usageCount: { increment: 1 },
      },
    });
    
    await prisma.apiKeyPool.update({
      where: { id: assignment.apiKeyId },
      data: {
        totalUsage: { increment: 1 },
      },
    });
    
    return { success: true, needsSwitch: false };
  }

  // Check if daily limit exceeded
  if (assignment.dailyUsage >= assignment.apiKey.dailyLimit) {
    return { success: false, needsSwitch: true, message: '当日额度已用尽' };
  }

  // Check if total limit exceeded (if set)
  if (assignment.apiKey.totalLimit && assignment.apiKey.totalUsage >= assignment.apiKey.totalLimit) {
    // Mark the key as exhausted
    await prisma.apiKeyPool.update({
      where: { id: assignment.apiKeyId },
      data: { isExhausted: true },
    });
    return { success: false, needsSwitch: true, message: '总额度已用尽' };
  }

  // Record usage
  await prisma.apiKeyAssignment.update({
    where: { id: assignment.id },
    data: {
      dailyUsage: { increment: 1 },
      usageCount: { increment: 1 },
      lastUsedAt: now,
    },
  });

  await prisma.apiKeyPool.update({
    where: { id: assignment.apiKeyId },
    data: {
      totalUsage: { increment: 1 },
    },
  });

  return { success: true, needsSwitch: false };
}

/**
 * Switch user to a new API key
 */
export async function switchApiKey(userId: string, reason: string): Promise<{ success: boolean; message: string; newKey?: boolean }> {
  // Get current assignment
  const currentAssignment = await getActiveAssignment(userId);
  
  // Deactivate current assignment if exists
  if (currentAssignment) {
    await prisma.apiKeyAssignment.update({
      where: { id: currentAssignment.id },
      data: {
        isActive: false,
        switchedAt: new Date(),
        switchReason: reason,
      },
    });
  }

  // Find a new available key
  const newKey = await getAvailableApiKey();
  
  if (!newKey) {
    return { success: false, message: '没有可用的 API 密钥', newKey: false };
  }

  // Create new assignment
  await assignApiKeyToUser(userId, newKey.id);

  return { success: true, message: 'API 密钥已更换', newKey: true };
}

/**
 * Handle API error and potentially switch key
 */
export async function handleApiError(userId: string, errorCode: number): Promise<{ switched: boolean; message?: string }> {
  // 429 = Rate Limit, 403 = Quota Exceeded
  if (errorCode === 429 || errorCode === 403) {
    const result = await switchApiKey(userId, `api_error_${errorCode}`);
    return { switched: result.success, message: result.message };
  }
  
  return { switched: false };
}

/**
 * Reset daily usage for all assignments (run at midnight)
 */
export async function resetDailyUsage(): Promise<number> {
  const result = await prisma.apiKeyAssignment.updateMany({
    data: {
      dailyUsage: 0,
      lastResetAt: new Date(),
    },
  });
  
  return result.count;
}

/**
 * Get user's API status
 */
export async function getUserApiStatus(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isBetaUser: true,
      aiSettings: true,
    },
  });

  if (!user) {
    return null;
  }

  const assignment = await getActiveAssignment(userId);
  
  if (!assignment) {
    return {
      isBetaUser: user.isBetaUser,
      hasAssignment: false,
      assignment: null,
    };
  }

  return {
    isBetaUser: user.isBetaUser,
    hasAssignment: true,
    assignment: {
      provider: assignment.apiKey.provider,
      dailyUsage: assignment.dailyUsage,
      dailyLimit: assignment.apiKey.dailyLimit,
      usageCount: assignment.usageCount,
      lastUsedAt: assignment.lastUsedAt,
      isExhausted: assignment.apiKey.isExhausted,
    },
  };
}

/**
 * Validate invite code and return if valid
 */
export async function validateInviteCode(code: string) {
  const inviteCode = await prisma.inviteCode.findUnique({
    where: { code },
  });

  if (!inviteCode) {
    return { valid: false, error: '内测码不存在' };
  }

  if (!inviteCode.isActive) {
    return { valid: false, error: '内测码已禁用' };
  }

  if (inviteCode.expiresAt && new Date() > inviteCode.expiresAt) {
    return { valid: false, error: '内测码已过期' };
  }

  if (inviteCode.usedCount >= inviteCode.maxUses) {
    return { valid: false, error: '内测码使用次数已达上限' };
  }

  return { valid: true, inviteCode };
}

/**
 * Use an invite code (increment usage count)
 */
export async function useInviteCode(codeId: string) {
  await prisma.inviteCode.update({
    where: { id: codeId },
    data: {
      usedCount: { increment: 1 },
    },
  });
}
