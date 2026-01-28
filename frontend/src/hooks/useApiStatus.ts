import { useState, useEffect, useCallback } from 'react';
import { authApi } from '../services/api';

interface ApiStatus {
  isBetaUser: boolean;
  hasAssignment: boolean;
  assignment: {
    provider: string;
    dailyUsage: number;
    dailyLimit: number;
    usageCount: number;
    lastUsedAt: string | null;
    isExhausted: boolean;
  } | null;
}

interface UseApiStatusResult {
  apiStatus: ApiStatus | null;
  isLoading: boolean;
  error: string | null;
  refreshStatus: () => Promise<void>;
  requestSwitch: () => Promise<{ success: boolean; message: string }>;
  usagePercentage: number;
  isNearLimit: boolean;
  isExhausted: boolean;
}

export function useApiStatus(): UseApiStatusResult {
  const [apiStatus, setApiStatus] = useState<ApiStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await authApi.getApiStatus();
      setApiStatus(response.data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取 API 状态失败');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const requestSwitch = useCallback(async () => {
    try {
      const response = await authApi.requestApiSwitch();
      await refreshStatus();
      return { success: true, message: response.data.data.message || 'API 已更换' };
    } catch (err) {
      return { success: false, message: err instanceof Error ? err.message : '更换 API 失败' };
    }
  }, [refreshStatus]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  // Calculate usage percentage
  const usagePercentage = apiStatus?.assignment 
    ? Math.round((apiStatus.assignment.dailyUsage / apiStatus.assignment.dailyLimit) * 100)
    : 0;

  // Check if near limit (>80%)
  const isNearLimit = usagePercentage >= 80;

  // Check if exhausted
  const isExhausted = apiStatus?.assignment?.isExhausted || false;

  return {
    apiStatus,
    isLoading,
    error,
    refreshStatus,
    requestSwitch,
    usagePercentage,
    isNearLimit,
    isExhausted,
  };
}
