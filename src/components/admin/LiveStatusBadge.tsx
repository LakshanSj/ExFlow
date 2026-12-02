import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, WifiOff } from 'lucide-react';
import { isSupabaseConfigured } from '../../lib/supabase';

export type RealtimeChannelState = 'connecting' | 'live' | 'disconnected';

export interface LiveStatusBadgeProps {
  channelState: RealtimeChannelState;
  lastUpdatedAt: number | null;
  staleAfterMs?: number;
}

/**
 * Displays explicit realtime connection state and last-update timestamp so
 * stale or disconnected operational data is never mistaken for live data.
 */
export function LiveStatusBadge({
  channelState,
  lastUpdatedAt,
  staleAfterMs = 60_000,
}: LiveStatusBadgeProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  const isStale = lastUpdatedAt !== null && now - lastUpdatedAt > staleAfterMs;
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const effectiveState: 'live' | 'stale' | 'disconnected' =
    !isSupabaseConfigured || isOffline || channelState === 'disconnected'
      ? 'disconnected'
      : isStale || channelState === 'connecting'
        ? 'stale'
        : 'live';

  const timeLabel = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Never';

  if (effectiveState === 'disconnected') {
    return (
      <span
        className="admin-badge admin-badge-red"
        title={`Realtime disconnected · Last updated ${timeLabel}`}
      >
        <WifiOff size={13} />
        <span>Disconnected · {timeLabel}</span>
      </span>
    );
  }

  if (effectiveState === 'stale') {
    return (
      <span
        className="admin-badge admin-badge-amber"
        title={`Data may be stale · Last updated ${timeLabel}`}
      >
        <AlertTriangle size={13} />
        <span>
          {channelState === 'connecting' ? 'Connecting' : 'Stale'} · {timeLabel}
        </span>
      </span>
    );
  }

  return (
    <span
      className="admin-badge admin-badge-green"
      title={`Realtime connected · Last updated ${timeLabel}`}
    >
      <Activity size={13} />
      <span>Live · Updated {timeLabel}</span>
    </span>
  );
}
