import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

// Generate or retrieve persistent session key for this tab/device
function getPresenceSessionKey(): string {
  try {
    let key = sessionStorage.getItem('exnav_presence_tab_id');
    if (!key) {
      key = `tab_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      sessionStorage.setItem('exnav_presence_tab_id', key);
    }
    return key;
  } catch {
    return `tab_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }
}

/**
 * Presence hook to track that this client is currently active on the website
 * or within a specific exhibition.
 */
export function useTrackVisitorPresence(exhibitionId?: string | null) {
  useEffect(() => {
    // When exhibitionId is explicitly null (e.g., exhibition still loading), wait until we have an ID.
    if (exhibitionId === null) return;

    const sessionKey = getPresenceSessionKey();
    const channelName = exhibitionId
      ? `exhibition-online-presence:${exhibitionId}`
      : 'website-online-presence';

    const channel = supabase.channel(channelName, {
      config: {
        presence: {
          key: sessionKey,
        },
      },
    });

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        try {
          await channel.track({
            online_at: new Date().toISOString(),
            user_agent: navigator.userAgent.substring(0, 50),
            role: 'visitor',
            ...(exhibitionId ? { exhibition_id: exhibitionId } : {}),
          });
        } catch {
          // ignore tracking error
        }
      }
    });

    return () => {
      channel.untrack().catch(() => {});
      supabase.removeChannel(channel);
    };
  }, [exhibitionId]);
}

/**
 * Hook for Admin Dashboard to watch REAL-TIME connected visitors.
 * When exhibitionId is provided, watches only that exhibition's presence channel
 * and excludes admin_dashboard sessions so counts start at 0 with no cross-exhibition overlap.
 */
export function useRealtimeOnlineCount(exhibitionId?: string | null) {
  const [realtimeCount, setRealtimeCount] = useState<number>(0);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (exhibitionId === null) {
      setRealtimeCount(0);
      setIsConnected(false);
      return;
    }

    const sessionKey = getPresenceSessionKey();
    const channelName = exhibitionId
      ? `exhibition-online-presence:${exhibitionId}`
      : 'website-online-presence';

    const channel = supabase.channel(channelName, {
      config: {
        presence: {
          key: sessionKey,
        },
      },
    });

    const updateCountFromPresence = () => {
      const state = channel.presenceState<Record<string, unknown>>();
      const visitorSessions = Object.values(state).filter((metas) => {
        if (!Array.isArray(metas)) return true;
        return metas.some((meta) => (meta as { role?: string })?.role !== 'admin_dashboard');
      });
      setRealtimeCount(visitorSessions.length);
    };

    channel
      .on('presence', { event: 'sync' }, updateCountFromPresence)
      .on('presence', { event: 'join' }, updateCountFromPresence)
      .on('presence', { event: 'leave' }, updateCountFromPresence)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setIsConnected(true);
          updateCountFromPresence();
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setIsConnected(false);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [exhibitionId]);

  return { realtimeCount, isConnected };
}
