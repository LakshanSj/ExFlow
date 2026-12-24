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

// ─── YouTube Helpers ──────────────────────────────────────────────────────────

function extractYoutubeVideoId(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;

  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /\/live\/([a-zA-Z0-9_-]{11})/,
    /\/embed\/([a-zA-Z0-9_-]{11})/,
    /\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = clean.match(pattern);
    if (match?.[1]) return match[1];
  }
  return clean;
}

function buildYoutubeEmbedUrl(videoId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : '';
  return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&mute=0&controls=0&playsinline=1&enablejsapi=1${origin}`;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const LiveBroadcastContext = createContext<LiveBroadcastContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function LiveBroadcastProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const isInsideExhibitionRoute =
    location.pathname.startsWith('/exhibitions/') ||
    location.pathname.startsWith('/exhibition/') ||
    location.pathname.startsWith('/e/');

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
  const userMutedBroadcastIdRef = useRef<string | null>(null);
  const confirmedPlayingRef = useRef(false);

  const stopIframePlayback = useCallback(() => {
    confirmedPlayingRef.current = false;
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
    // Always clear previous exhibition's broadcast & stop audio immediately on switch
    userMutedBroadcastIdRef.current = null;
    setActiveBroadcast(null);
    stopIframePlayback();

    if (!activeExhibitionId) {
      return;
    }

    let cancelled = false;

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
        if (cancelled) return;

        if (data && data.length > 0 && data[0].exhibition_id === activeExhibitionId) {
          setActiveBroadcast(data[0]);
        } else {
          userMutedBroadcastIdRef.current = null;
          setActiveBroadcast(null);
          stopIframePlayback();
        }
      } catch (err) {
        if (!cancelled) {
          console.error('LiveBroadcastContext: Error fetching active broadcast:', err);
        }
      }
    };

    fetchScopedBroadcast();

    let pollInterval: ReturnType<typeof setInterval> | null = null;
    const channel = supabase
      .channel(`live-broadcast-public-feed:${activeExhibitionId}`)
      .on('broadcast', { event: 'broadcast_stopped' }, (msg) => {
        if (cancelled) return;
        const payloadExId = (msg?.payload as { exhibitionId?: string } | undefined)?.exhibitionId;
        if (payloadExId && payloadExId !== activeExhibitionId) return;
        userMutedBroadcastIdRef.current = null;
        setActiveBroadcast(null);
        stopIframePlayback();
      })
      .on('broadcast', { event: 'broadcast_started' }, (msg) => {
        if (cancelled) return;
        const incoming = (msg?.payload as { broadcast?: Announcement } | undefined)?.broadcast;
        if (incoming && incoming.exhibition_id === activeExhibitionId && incoming.is_active) {
          setActiveBroadcast(incoming);
        }
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'announcements',
          filter: `exhibition_id=eq.${activeExhibitionId}`,
        },
        (payload) => {
          if (cancelled) return;
          const { eventType } = payload;
          if (eventType === 'INSERT' || eventType === 'UPDATE') {
            const ann = payload.new as Announcement;
            if (ann.exhibition_id !== activeExhibitionId) return;
            if (ann.type === 'broadcast') {
              if (ann.is_active) {
                setActiveBroadcast(ann);
              } else {
                userMutedBroadcastIdRef.current = null;
                setActiveBroadcast(null);
                stopIframePlayback();
              }
            }
          } else if (eventType === 'DELETE') {
            const oldId = payload.old.id;
            setActiveBroadcast((prev) => {
              if (prev?.id === oldId) {
                userMutedBroadcastIdRef.current = null;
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
          if (!pollInterval && !cancelled) {
            pollInterval = setInterval(fetchScopedBroadcast, 10_000);
          }
        }
      });

    // Lightweight fallback poll so any missed socket event still terminates audio promptly
    const backgroundPoll = setInterval(fetchScopedBroadcast, 15_000);

    return () => {
      cancelled = true;
      if (pollInterval) clearInterval(pollInterval);
      clearInterval(backgroundPoll);
      supabase.removeChannel(channel);
    };
  }, [activeExhibitionId, stopIframePlayback]);

  // ── Audio helpers ─────────────────────────────────────────────────────────

  const scopedActiveBroadcast =
    activeBroadcast &&
    activeExhibitionId &&
    activeBroadcast.exhibition_id === activeExhibitionId
      ? activeBroadcast
      : null;

  const youtubeId = extractYoutubeVideoId(scopedActiveBroadcast?.message || '');

  // Reset confirmed playback state when the video ID changes
  useEffect(() => {
    confirmedPlayingRef.current = false;
  }, [youtubeId]);

  // Listen for YouTube iframe player state reports to know if unmuted playback actually started
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (typeof e.origin !== 'string' || !e.origin.includes('youtube.com')) return;
      let data: {
        event?: string;
        info?: number | { playerState?: number; muted?: boolean };
      } | null = null;
      if (typeof e.data === 'string') {
        try {
          data = JSON.parse(e.data);
        } catch {
          return;
        }
      } else if (e.data && typeof e.data === 'object') {
        data = e.data;
      }
      if (!data) return;

      if (data.event === 'onStateChange' && typeof data.info === 'number') {
        if (data.info === 1) {
          confirmedPlayingRef.current = true;
        } else if (data.info === 0 || data.info === 2) {
          confirmedPlayingRef.current = false;
        }
      } else if (data.event === 'infoDelivery' && data.info && typeof data.info === 'object') {
        const { playerState, muted } = data.info;
        if (playerState === 1 && muted !== true) {
          confirmedPlayingRef.current = true;
        } else if (playerState === 0 || playerState === 2 || muted === true) {
          confirmedPlayingRef.current = false;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Auto-start playback by default when entering an exhibition with an active broadcast
  useEffect(() => {
    if (
      scopedActiveBroadcast &&
      youtubeId &&
      !isPlaying &&
      userMutedBroadcastIdRef.current !== scopedActiveBroadcast.id
    ) {
      setIsPlaying(true);
    }
  }, [scopedActiveBroadcast, youtubeId, isPlaying]);

  // Keep iframe in sync when youtubeId changes while playing
  useEffect(() => {
    if (isPlaying && iframeRef.current && youtubeId) {
      iframeRef.current.src = buildYoutubeEmbedUrl(youtubeId);
    }
  }, [youtubeId, isPlaying]);

  // Fallback for cold page loads where browsers defer unmuted autoplay until first user gesture
  useEffect(() => {
    if (!isPlaying || !youtubeId) return;

    const detach = () => {
      window.removeEventListener('click', unlockPlayback, true);
      window.removeEventListener('touchend', unlockPlayback, true);
      window.removeEventListener('keydown', unlockPlayback, true);
    };

    const unlockPlayback = (e: Event) => {
      const target = e.target;
      if (target instanceof Element && target.closest('[data-broadcast-mute-btn]')) {
        return;
      }
      detach();
      if (!confirmedPlayingRef.current && iframeRef.current) {
        iframeRef.current.src = buildYoutubeEmbedUrl(youtubeId);
        try {
          iframeRef.current.contentWindow?.postMessage(
            '{"event":"command","func":"unMute","args":""}',
            '*'
          );
          iframeRef.current.contentWindow?.postMessage(
            '{"event":"command","func":"playVideo","args":""}',
            '*'
          );
        } catch {
          // ignore cross-origin postMessage errors
        }
      }
    };

    window.addEventListener('click', unlockPlayback, true);
    window.addEventListener('touchend', unlockPlayback, true);
    window.addEventListener('keydown', unlockPlayback, true);

    return detach;
  }, [isPlaying, youtubeId]);

  const handleListen = useCallback(() => {
    userMutedBroadcastIdRef.current = null;
    confirmedPlayingRef.current = false;
    setIsPlaying(true);
    if (iframeRef.current && youtubeId) {
      iframeRef.current.src = buildYoutubeEmbedUrl(youtubeId);
    }
  }, [youtubeId]);

  const handleMute = useCallback(() => {
    userMutedBroadcastIdRef.current = scopedActiveBroadcast?.id ?? null;
    stopIframePlayback();
  }, [scopedActiveBroadcast, stopIframePlayback]);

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
        activeBroadcast: scopedActiveBroadcast,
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
            bottom: 0,
            right: 0,
            width: '2px',
            height: '2px',
            overflow: 'hidden',
            zIndex: 0,
            pointerEvents: 'none',
            opacity: 0.001,
          }}
        >
          <iframe
            ref={iframeRef}
            width="200"
            height="200"
            src="about:blank"
            title="Live Broadcast Audio Stream"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; picture-in-picture"
            onLoad={() => {
              try {
                iframeRef.current?.contentWindow?.postMessage(
                  '{"event":"listening","id":"exflow-broadcast"}',
                  '*'
                );
              } catch {
                // ignore cross-origin postMessage errors
              }
            }}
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
