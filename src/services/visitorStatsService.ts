/**
 * Visitor Stats Tracking Service
 *
 * Tracks per-exhibition visitor counts starting from 0:
 * 1. Today's count (unique devices visiting the exhibition today)
 * 2. All-time count (cumulative unique devices that visited the exhibition)
 *
 * Synchronizes in real time across clients and persists in Supabase app_settings.
 */

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';

export interface VisitorStats {
  today_date: string;       // "YYYY-MM-DD"
  today_count: number;      // Total unique visitors today
  all_time_count: number;   // Total unique visitors all time
  last_updated?: string;
}

const APP_SETTINGS_KEY = 'exhibition_visitor_stats';
const STORAGE_KEY_STATS_PREFIX = 'exnav_visitor_stats_cache_';
const STORAGE_KEY_CLIENT_DATE_PREFIX = 'exnav_client_visit_date_';
const STORAGE_KEY_CLIENT_ALL_TIME_PREFIX = 'exnav_client_visit_all_time_';

const BROADCAST_CHANNEL = 'visitor-stats-sync';
const LOCAL_EVENT = 'visitor-stats-updated';

function getTodayDateString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createEmptyVisitorStats(): VisitorStats {
  return {
    today_date: getTodayDateString(),
    today_count: 0,
    all_time_count: 0,
  };
}

export const DEFAULT_VISITOR_STATS: VisitorStats = {
  today_date: getTodayDateString(),
  today_count: 0,
  all_time_count: 0,
};

function getCacheKey(exhibitionId?: string | null): string {
  return `${STORAGE_KEY_STATS_PREFIX}${exhibitionId || 'none'}`;
}

/**
 * Loads cached visitor stats from localStorage for a specific exhibition.
 */
export function getLocalVisitorStats(exhibitionId?: string | null): VisitorStats {
  if (typeof window === 'undefined' || !exhibitionId) return createEmptyVisitorStats();
  try {
    const raw = localStorage.getItem(getCacheKey(exhibitionId));
    if (raw) {
      const parsed = JSON.parse(raw) as VisitorStats;
      const today = getTodayDateString();
      if (parsed.today_date !== today) {
        return {
          today_date: today,
          today_count: 0,
          all_time_count: Math.max(0, Number(parsed.all_time_count) || 0),
        };
      }
      return {
        today_date: parsed.today_date,
        today_count: Math.max(0, Number(parsed.today_count) || 0),
        all_time_count: Math.max(0, Number(parsed.all_time_count) || 0),
        last_updated: parsed.last_updated,
      };
    }
  } catch {
    // fallback to 0 / 0
  }
  return createEmptyVisitorStats();
}

function setLocalVisitorStats(stats: VisitorStats, exhibitionId?: string | null) {
  if (typeof window === 'undefined' || !exhibitionId) return;
  try {
    localStorage.setItem(getCacheKey(exhibitionId), JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

async function fetchStatsMapFromSupabase(): Promise<Record<string, VisitorStats>> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', APP_SETTINGS_KEY)
    .maybeSingle();

  if (error || !data?.value || typeof data.value !== 'object') {
    return {};
  }
  return data.value as Record<string, VisitorStats>;
}

/**
 * Fetches current visitor stats for a specific exhibition from Supabase.
 * Starts at 0 / 0 when no visits have been recorded yet.
 */
export async function fetchVisitorStats(exhibitionId?: string | null): Promise<VisitorStats> {
  if (!exhibitionId) return createEmptyVisitorStats();
  const today = getTodayDateString();

  try {
    const map = await fetchStatsMapFromSupabase();
    const raw = map[exhibitionId];
    if (raw) {
      const allTime = Math.max(0, Number(raw.all_time_count) || 0);
      if (raw.today_date !== today) {
        const rolledOver: VisitorStats = {
          today_date: today,
          today_count: 0,
          all_time_count: allTime,
          last_updated: new Date().toISOString(),
        };
        setLocalVisitorStats(rolledOver, exhibitionId);
        return rolledOver;
      }
      const normalized: VisitorStats = {
        today_date: raw.today_date,
        today_count: Math.max(0, Number(raw.today_count) || 0),
        all_time_count: allTime,
        last_updated: raw.last_updated,
      };
      setLocalVisitorStats(normalized, exhibitionId);
      return normalized;
    }
  } catch (err) {
    console.warn('Could not fetch exhibition visitor stats from Supabase:', err);
  }

  return getLocalVisitorStats(exhibitionId);
}

/**
 * Saves / updates visitor stats for a specific exhibition in Supabase and broadcasts to clients.
 */
export async function saveVisitorStats(
  newStats: VisitorStats,
  exhibitionId?: string | null
): Promise<boolean> {
  if (!exhibitionId) return false;

  const statsToSave: VisitorStats = {
    today_date: newStats.today_date || getTodayDateString(),
    today_count: Math.max(0, Number(newStats.today_count) || 0),
    all_time_count: Math.max(0, Number(newStats.all_time_count) || 0),
    last_updated: new Date().toISOString(),
  };

  setLocalVisitorStats(statsToSave, exhibitionId);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(LOCAL_EVENT, { detail: { exhibitionId, stats: statsToSave } })
    );
  }

  try {
    const channel = supabase.channel(BROADCAST_CHANNEL);
    channel.send({
      type: 'broadcast',
      event: 'stats_updated',
      payload: { exhibitionId, stats: statsToSave },
    });
  } catch {
    // ignore broadcast failures
  }

  try {
    const currentMap = await fetchStatsMapFromSupabase();
    const nextMap: Record<string, VisitorStats> = {
      ...currentMap,
      [exhibitionId]: statsToSave,
    };

    const { error } = await supabase.from('app_settings').upsert(
      {
        key: APP_SETTINGS_KEY,
        value: nextMap,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to save exhibition visitor stats to Supabase:', err);
    return false;
  }
}

/**
 * Records a client visit for a specific published exhibition.
 * Deduplicated per device per exhibition:
 * - Counts once per day for that exhibition's "Today's count"
 * - Counts once ever for that exhibition's "All-Time count"
 */
const recordedExhibitionsInSession = new Set<string>();

export function __resetSessionVisitTrackingForTests(): void {
  recordedExhibitionsInSession.clear();
}

export async function recordClientVisit(exhibitionId?: string | null): Promise<void> {
  if (typeof window === 'undefined' || !exhibitionId) return;
  if (recordedExhibitionsInSession.has(exhibitionId)) return;
  recordedExhibitionsInSession.add(exhibitionId);

  const today = getTodayDateString();
  const dateKey = `${STORAGE_KEY_CLIENT_DATE_PREFIX}${exhibitionId}`;
  const allTimeKey = `${STORAGE_KEY_CLIENT_ALL_TIME_PREFIX}${exhibitionId}`;

  const lastVisitedDate = localStorage.getItem(dateKey);
  const hasVisitedAllTime = localStorage.getItem(allTimeKey) === 'true';

  const isNewToday = lastVisitedDate !== today;
  const isNewAllTime = !hasVisitedAllTime;

  if (!isNewToday && !isNewAllTime) {
    return;
  }

  localStorage.setItem(dateKey, today);
  localStorage.setItem(allTimeKey, 'true');

  try {
    const current = await fetchVisitorStats(exhibitionId);
    let todayCount = current.today_count;
    let allTimeCount = current.all_time_count;

    if (current.today_date !== today) {
      todayCount = 1;
    } else if (isNewToday) {
      todayCount += 1;
    }

    if (isNewAllTime) {
      allTimeCount += 1;
    }

    await saveVisitorStats(
      {
        today_date: today,
        today_count: todayCount,
        all_time_count: allTimeCount,
      },
      exhibitionId
    );
  } catch (err) {
    console.warn('Error recording exhibition client visit count:', err);
  }
}

/**
 * React hook for Admin Dashboard to view and manage per-exhibition Total Visitor Counts.
 */
export function useVisitorStats(exhibitionId?: string | null) {
  const [stats, setStats] = useState<VisitorStats>(() => getLocalVisitorStats(exhibitionId));
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const fresh = await fetchVisitorStats(exhibitionId);
    setStats(fresh);
    setLoading(false);
  }, [exhibitionId]);

  useEffect(() => {
    setStats(getLocalVisitorStats(exhibitionId));
    refresh();

    const handleLocal = (e: Event) => {
      const detail = (e as CustomEvent<{ exhibitionId?: string; stats?: VisitorStats }>).detail;
      if (detail?.exhibitionId === exhibitionId && detail.stats) {
        setStats(detail.stats);
      }
    };
    window.addEventListener(LOCAL_EVENT, handleLocal);

    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase.channel(BROADCAST_CHANNEL);
      channel
        .on('broadcast', { event: 'stats_updated' }, (msg) => {
          const payload = msg?.payload as { exhibitionId?: string; stats?: VisitorStats } | undefined;
          const incomingStats = payload?.stats;
          if (payload?.exhibitionId === exhibitionId && incomingStats) {
            setStats(incomingStats);
            setLocalVisitorStats(incomingStats, exhibitionId);
          }
        })
        .subscribe();
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener(LOCAL_EVENT, handleLocal);
      if (channel) supabase.removeChannel(channel);
    };
  }, [exhibitionId, refresh]);

  const saveStats = useCallback(
    (newStats: VisitorStats) => saveVisitorStats(newStats, exhibitionId),
    [exhibitionId]
  );

  return {
    stats,
    loading,
    refresh,
    saveStats,
  };
}
