import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { supabase } from '../lib/supabase';
import {
  flushOfflineQueue,
  isSnapshotStale,
  loadOfflineQueue,
  loadVenueSnapshot,
  type QueuedAction,
} from '../services/offlineStore';

export type ReliabilityStatus =
  | 'online'
  | 'offline'
  | 'reconnecting'
  | 'synchronizing'
  | 'sync_failed'
  | 'stale';

interface NetworkContextValue {
  status: ReliabilityStatus;
  isOnline: boolean;
  lastSyncedAt: number | null;
  pendingQueueCount: number;
  markSynced: (timestamp?: number) => void;
  refreshQueueCount: () => void;
  syncNow: () => Promise<void>;
}

const NetworkContext = createContext<NetworkContextValue | null>(null);

async function sendQueuedAction(action: QueuedAction): Promise<void> {
  if (action.kind === 'analytics_event') {
    const { error } = await supabase.from('analytics_events').insert(action.payload);
    if (error) throw error;
  }
}

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [status, setStatus] = useState<ReliabilityStatus>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
    const snap = loadVenueSnapshot();
    if (snap && isSnapshotStale(snap)) return 'stale';
    return 'online';
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => {
    return loadVenueSnapshot()?.lastSyncedAt ?? null;
  });
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(() => {
    return loadOfflineQueue().length;
  });

  const refreshQueueCount = useCallback(() => {
    setPendingQueueCount(loadOfflineQueue().length);
  }, []);

  const markSynced = useCallback((timestamp = Date.now()) => {
    setLastSyncedAt(timestamp);
    if (typeof navigator === 'undefined' || navigator.onLine) {
      setStatus('online');
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setStatus('offline');
      return;
    }

    const queue = loadOfflineQueue();
    if (queue.length === 0) {
      const snap = loadVenueSnapshot();
      setStatus(snap && isSnapshotStale(snap) ? 'stale' : 'online');
      return;
    }

    setStatus('synchronizing');
    const result = await flushOfflineQueue(sendQueuedAction);
    setPendingQueueCount(result.remaining);
    if (result.failed > 0 && result.remaining > 0) {
      setStatus('sync_failed');
    } else {
      setLastSyncedAt(Date.now());
      setStatus('online');
    }
  }, []);

  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
      setStatus('offline');
    };

    const handleOnline = () => {
      setIsOnline(true);
      setStatus('reconnecting');
      setTimeout(() => {
        syncNow();
      }, 600);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    // Flush any leftover queued items on startup if online
    if (navigator.onLine && loadOfflineQueue().length > 0) {
      syncNow();
    }

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [syncNow]);

  return (
    <NetworkContext.Provider
      value={{
        status,
        isOnline,
        lastSyncedAt,
        pendingQueueCount,
        markSynced,
        refreshQueueCount,
        syncNow,
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
}

export function useNetworkStatus(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) {
    throw new Error('useNetworkStatus must be used inside NetworkProvider');
  }
  return ctx;
}
