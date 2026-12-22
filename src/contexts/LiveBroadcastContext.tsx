import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { supabase, type Announcement } from '../lib/supabase';

// ─── Types ────────────────────────────────────────────────────────────────────

interface LiveBroadcastContextValue {
  /** Currently active broadcast announcement, or null when none is live */
  activeBroadcast: Announcement | null;
  /** Whether the audio is actively playing (iframe loaded and running) */
  isPlaying: boolean;
  /** Whether the user has dismissed the full banner (mini-button still visible) */
  isDismissed: boolean;
  /** Start playing audio */
  handleListen: () => void;
  /** Mute / pause audio */
  handleMute: () => void;
  /** Dismiss the full banner (audio keeps state, mini-button remains) */
  handleDismiss: () => void;
  /** Re-show the full banner after it was dismissed */
  handleExpand: () => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const LiveBroadcastContext = createContext<LiveBroadcastContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function LiveBroadcastProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const isInsideExhibitionRoute =
    location.pathname.startsWith('/exhibitions/') || location.pathname.startsWith('/exhibition/');

  const [scopedExhibitionId, setScopedExhibitionId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return (window as Window & { __exflowActiveVisitorExhibitionId?: string | null }).__exflowActiveVisitorExhibitionId ?? null;
  });

  useEffect(() => {
    const handleExhibitionChange = (e: Event) => {
      const detail = (e as CustomEvent<{ exhibitionId?: string | null }>).detail;
      setScopedExhibitionId(detail?.exhibitionId ?? null);
    };
    window.addEventListener('visitor-exhibition-changed', handleExhibitionChange);
    return () => {
      window.removeEventListener('visitor-exhibition-changed', handleExhibitionChange);
    };
  }, []);

  const activeExhibitionId = isInsideExhibitionRoute ? scopedExhibitionId : null;

  const [activeBroadcast, setActiveBroadcast] = useState<Announcement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const stopIframePlayback = useCallback(() => {
    setIsPlaying(false);
    if (iframeRef.current) {
      try {
        iframeRef.current.contentWindow?.postMessage(
          '{"event":"command","func":"stopVideo","args":""}',
          '*'
        );
      } catch {
        // ignore cross-origin postMessage errors
      }
      iframeRef.current.src = 'about:blank';
    }
  }, []);

  // ── Fetch + Real-time subscription scoped to activeExhibitionId ───────────

  useEffect(() => {
    if (!activeExhibitionId) {
      setActiveBroadcast(null);
      stopIframePlayback();
      return;
    }

    const fetchScopedBroadcast = async () => {
      try {
        const { data, error } = await supabase
          .from('announcements')
          .select('*')
          .eq('type', 'broadcast')
          .eq('is_active', true)
          .eq('exhibition_id', activeExhibitionId)
          .order('updated_at', { ascending: false })
          .limit(1);

        if (error) throw error;
        if (data && data.length > 0) {
          setActiveBroadcast(data[0]);
        } else {
          setActiveBroadcast(null);
          stopIframePlayback();
        }
      } catch (err) {
        console.error('LiveBroadcastContext: Error fetching active broadcast:', err);
      }
    };

    fetchScopedBroadcast();

    let pollInterval: ReturnType<typeof setInterval> | null = null;
    const channel = supabase
      .channel(`live-broadcast-public-feed:${activeExhibitionId}`)
      .on('broadcast', { event: 'broadcast_stopped' }, () => {
        setActiveBroadcast(null);
        stopIframePlayback();
      })
      .on('broadcast', { event: 'broadcast_started' }, (msg) => {
        const incoming = (msg?.payload as { broadcast?: Announcement } | undefined)?.broadcast;
        if (incoming && incoming.exhibition_id === activeExhibitionId && incoming.is_active) {
          setActiveBroadcast(incoming);
        }
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        (payload) => {
          const { eventType } = payload;
          if (eventType === 'INSERT' || eventType === 'UPDATE') {
            const ann = payload.new as Announcement;
            if (ann.exhibition_id !== activeExhibitionId) return;
            if (ann.type === 'broadcast') {
              if (ann.is_active) {
                setActiveBroadcast(ann);
              } else {
                setActiveBroadcast(null);
                stopIframePlayback();
              }
            }
          } else if (eventType === 'DELETE') {
            const oldId = payload.old.id;
            setActiveBroadcast((prev) => {
              if (prev?.id === oldId) {
                stopIframePlayback();
                return null;
              }
              return prev;
            });
          }
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (!pollInterval) {
            pollInterval = setInterval(fetchScopedBroadcast, 10_000);
          }
        }
      });

    // Lightweight fallback poll so any missed socket event still terminates audio promptly
    const backgroundPoll = setInterval(fetchScopedBroadcast, 15_000);

    return () => {
      if (pollInterval) clearInterval(pollInterval);
      clearInterval(backgroundPoll);
      supabase.removeChannel(channel);
    };
  }, [activeExhibitionId, stopIframePlayback]);

  // ── Audio helpers ─────────────────────────────────────────────────────────

  const youtubeId = activeBroadcast?.message || '';

  // Keep iframe in sync when youtubeId changes while playing
  useEffect(() => {
    if (isPlaying && iframeRef.current && youtubeId) {
      iframeRef.current.src = `https://www.youtube.com/embed/${youtubeId}?autoplay=1&mute=0&controls=0&playsinline=1&enablejsapi=1`;
    }
  }, [youtubeId, isPlaying]);

  const handleListen = useCallback(() => {
    setIsPlaying(true);
    if (iframeRef.current && youtubeId) {
      iframeRef.current.src = `https://www.youtube.com/embed/${youtubeId}?autoplay=1&mute=0&controls=0&playsinline=1&enablejsapi=1`;
    }
  }, [youtubeId]);

  const handleMute = useCallback(() => {
    stopIframePlayback();
  }, [stopIframePlayback]);

  const handleDismiss = useCallback(() => {
    if (activeBroadcast) {
      sessionStorage.setItem('dismissed_broadcast_time', activeBroadcast.updated_at);
    }
    setIsDismissed(true);
    // NOTE: We do NOT stop audio on dismiss — user can keep listening via mini-button
  }, [activeBroadcast]);

  const handleExpand = useCallback(() => {
    setIsDismissed(false);
  }, []);

  // ── Hidden YouTube iframe — always in DOM while broadcast is active ────────

  return (
    <LiveBroadcastContext.Provider
      value={{
        activeBroadcast,
        isPlaying,
        isDismissed,
        handleListen,
        handleMute,
        handleDismiss,
        handleExpand,
      }}
    >
      {children}

      {/* 
        Always-in-DOM YouTube iframe for iOS Safari audio compatibility.
        Placed inside a 2×2 px overflow-hidden container so it's truly invisible
        to the user while remaining fully active for autoplay / gesture tracking.
      */}
      {youtubeId && (
        <div
          style={{
            position: 'fixed',
            top: '0px',
            left: '0px',
            width: '2px',
            height: '2px',
            overflow: 'hidden',
            zIndex: -1000,
            pointerEvents: 'none',
            opacity: 0.99,
          }}
        >
          <iframe
            ref={iframeRef}
            width="200"
            height="200"
            src="about:blank"
            title="Live Broadcast Audio Stream"
            allow="autoplay; encrypted-media"
            style={{ border: 'none' }}
          />
        </div>
      )}
    </LiveBroadcastContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useLiveBroadcast(): LiveBroadcastContextValue {
  const ctx = useContext(LiveBroadcastContext);
  if (!ctx) {
    throw new Error('useLiveBroadcast must be used inside <LiveBroadcastProvider>');
  }
  return ctx;
}
