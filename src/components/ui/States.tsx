import type { ReactNode } from 'react';
import { AlertCircle, RefreshCw, WifiOff, Inbox } from 'lucide-react';
import { Button } from './Button';

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`exnav-skeleton ${className}`} aria-hidden="true" />;
}

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Explains why no content is shown and offers a clear next action.
 */
export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-8 px-4 rounded-[16px] bg-white border border-[#E4E7EC]">
      <div className="w-11 h-11 rounded-full bg-[#F1F5F9] text-[#475467] flex items-center justify-center mb-3">
        {icon ?? <Inbox size={20} />}
      </div>
      <p className="text-[15px] font-semibold text-[#101828]">{title}</p>
      {description && (
        <p className="text-[13px] text-[#475467] mt-1 max-w-sm">{description}</p>
      )}
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

/**
 * Concise error panel with retry action.
 */
export function ErrorState({
  title = 'Unable to load venue data',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[16px] bg-[#FFF1F2] border border-[#FECDD3] text-[#881337]"
    >
      <div className="flex items-start gap-3">
        <AlertCircle size={18} className="text-[#E11D48] shrink-0 mt-0.5" />
        <div>
          <p className="text-[14px] font-semibold">{title}</p>
          <p className="text-[13px] text-[#9F1239] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw size={14} />}
          className="shrink-0"
        >
          Retry
        </Button>
      )}
    </div>
  );
}

export interface OfflineNoticeProps {
  isOffline: boolean;
  isStale?: boolean;
  lastSyncedAt?: number | null;
  onSync?: () => void;
}

/**
 * Inline notice communicating offline/stale cache limitations honestly.
 */
export function OfflineNotice({
  isOffline,
  isStale = false,
  lastSyncedAt,
  onSync,
}: OfflineNoticeProps) {
  if (!isOffline && !isStale) return null;

  const syncedText = lastSyncedAt
    ? `Last updated ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Using cached venue data';

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[12px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[13px]"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff size={15} className="shrink-0 text-[#D97706]" />
        <span className="truncate">
          {isOffline
            ? `Offline mode: showing cached stalls & map (${syncedText}). Live updates paused.`
            : `Cached data may be stale (${syncedText}).`}
        </span>
      </div>
      {!isOffline && onSync && (
        <button
          type="button"
          onClick={onSync}
          className="text-[12px] font-semibold text-[#B45309] hover:underline shrink-0 cursor-pointer"
        >
          Refresh
        </button>
      )}
    </div>
  );
}
