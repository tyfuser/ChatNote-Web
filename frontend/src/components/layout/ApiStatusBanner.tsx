import { useState, useEffect } from 'react';
import { useApiStatus } from '../../hooks/useApiStatus';
import toast from 'react-hot-toast';

export default function ApiStatusBanner() {
  const { apiStatus, isNearLimit, isExhausted, requestSwitch, refreshStatus, usagePercentage } = useApiStatus();
  const [dismissed, setDismissed] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);

  // Reset dismissed state when status changes significantly
  useEffect(() => {
    if (isExhausted) {
      setDismissed(false);
    }
  }, [isExhausted]);

  // Don't show for non-beta users or if no assignment
  if (!apiStatus?.isBetaUser || !apiStatus?.hasAssignment) {
    return null;
  }

  // Don't show if dismissed and not exhausted
  if (dismissed && !isExhausted) {
    return null;
  }

  // Don't show if usage is normal
  if (!isNearLimit && !isExhausted) {
    return null;
  }

  const handleSwitch = async () => {
    setIsSwitching(true);
    const result = await requestSwitch();
    setIsSwitching(false);
    
    if (result.success) {
      toast.success(result.message);
      setDismissed(true);
    } else {
      toast.error(result.message);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
  };

  if (isExhausted) {
    return (
      <div className="bg-red-500/10 border-b border-red-500/30">
        <div className="max-w-7xl mx-auto px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-3">
              <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <p className="text-red-400 text-sm">
                <span className="font-medium">API 额度已用尽！</span>
                <span className="hidden sm:inline"> 请点击更换以继续使用 AI 功能。</span>
              </p>
            </div>
            <button
              onClick={handleSwitch}
              disabled={isSwitching}
              className="px-4 py-1.5 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600 disabled:opacity-50 transition-colors"
            >
              {isSwitching ? '更换中...' : '更换 API'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isNearLimit) {
    return (
      <div className="bg-yellow-500/10 border-b border-yellow-500/30">
        <div className="max-w-7xl mx-auto px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-3">
              <svg className="w-5 h-5 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-yellow-400 text-sm">
                <span className="font-medium">今日 API 额度已使用 {usagePercentage}%</span>
                <span className="hidden sm:inline">
                  {' '}({apiStatus.assignment?.dailyUsage} / {apiStatus.assignment?.dailyLimit} 次)
                </span>
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={handleSwitch}
                disabled={isSwitching}
                className="px-4 py-1.5 rounded-lg bg-yellow-500/20 text-yellow-400 text-sm font-medium hover:bg-yellow-500/30 disabled:opacity-50 transition-colors"
              >
                {isSwitching ? '更换中...' : '提前更换'}
              </button>
              <button
                onClick={handleDismiss}
                className="p-1.5 rounded-lg text-yellow-400 hover:bg-yellow-500/20 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
