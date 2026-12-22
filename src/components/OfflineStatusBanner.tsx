import { WifiOff, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useNetworkStatus } from '../contexts/NetworkContext';

export function OfflineStatusBanner() {
  const { status, lastSyncedAt, pendingQueueCount, syncNow } = useNetworkStatus();

  if (status === 'stale' || (status === 'online' && pendingQueueCount === 0)) {
    return null;
  }

  const syncedLabel = lastSyncedAt
    ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Using local venue cache';

  const config = {
    offline: {
      bg: 'rgba(15, 23, 42, 0.92)',
      border: 'rgba(245, 158, 11, 0.45)',
      color: '#FCD34D',
      icon: <WifiOff size={14} />,
      text: `Offline mode · Cached navigation active (${syncedLabel})`,
    },
    reconnecting: {
      bg: 'rgba(15, 23, 42, 0.92)',
      border: 'rgba(56, 189, 248, 0.45)',
      color: '#38BDF8',
      icon: <RefreshCw size={14} className="spinner" />,
      text: 'Reconnecting to venue services...',
    },
    synchronizing: {
      bg: 'rgba(15, 23, 42, 0.92)',
      border: 'rgba(56, 189, 248, 0.45)',
      color: '#38BDF8',
      icon: <RefreshCw size={14} className="spinner" />,
      text: `Synchronizing ${pendingQueueCount} queued update${pendingQueueCount === 1 ? '' : 's'}...`,
    },
    sync_failed: {
      bg: 'rgba(127, 29, 29, 0.92)',
      border: 'rgba(248, 113, 113, 0.45)',
      color: '#FCA5A5',
      icon: <AlertTriangle size={14} />,
      text: `Sync failed (${pendingQueueCount} pending)`,
    },
    stale: {
      bg: 'rgba(15, 23, 42, 0.9)',
      border: 'rgba(245, 158, 11, 0.4)',
      color: '#FDE68A',
      icon: <AlertTriangle size={14} />,
      text: `Cached venue data may be stale (${syncedLabel})`,
    },
    online: {
      bg: 'rgba(6, 78, 59, 0.92)',
      border: 'rgba(52, 211, 153, 0.4)',
      color: '#6EE7B7',
      icon: <CheckCircle2 size={14} />,
      text: `${pendingQueueCount} update${pendingQueueCount === 1 ? '' : 's'} ready to sync`,
    },
  }[status];

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9500,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.45rem 0.85rem',
        borderRadius: '9999px',
        background: config.bg,
        border: `1px solid ${config.border}`,
        color: config.color,
        fontSize: '0.76rem',
        fontWeight: 600,
        backdropFilter: 'blur(8px)',
        boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
        maxWidth: 'calc(100vw - 24px)',
      }}
    >
      {config.icon}
      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {config.text}
      </span>
      {(status === 'sync_failed' || (status === 'online' && pendingQueueCount > 0)) && (
        <button
          type="button"
          onClick={syncNow}
          style={{
            background: 'rgba(255,255,255,0.14)',
            border: 'none',
            color: '#fff',
            borderRadius: '9999px',
            padding: '0.15rem 0.55rem',
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
      )}
    </div>
  );
}
