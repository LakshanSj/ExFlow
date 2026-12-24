import {
  type Store,
  type NavigationNode,
  type NavigationEdge,
  type Exhibition,
  type Category,
  type VenueFloor,
  type IndoorFeature,
} from '../lib/supabase';

export const OFFLINE_CACHE_VERSION = 1;
export const OFFLINE_VENUE_CACHE_KEY = 'exnav_offline_venue_cache_v1';
export const OFFLINE_QUEUE_KEY = 'exnav_offline_sync_queue_v1';
export const DEFAULT_STALE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface CachedVenueSnapshot {
  version: number;
  lastSyncedAt: number;
  stores: Store[];
  nodes: NavigationNode[];
  edges: NavigationEdge[];
  exhibitions?: Exhibition[];
  categories?: Category[];
  floors?: VenueFloor[];
  indoorFeatures?: IndoorFeature[];
  settings?: Record<string, unknown> | null;
}

export interface QueuedAction {
  id: string;
  dedupeKey: string;
  kind: 'analytics_event';
  payload: {
    event_type: string;
    target_id: string | null;
    target_name: string;
    metadata: Record<string, unknown>;
    user_id: string | null;
  };
  createdAt: number;
  attempts: number;
}

/**
 * Validates that a parsed cache object matches the expected schema and version.
 */
export function isValidVenueSnapshot(raw: unknown): raw is CachedVenueSnapshot {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== OFFLINE_CACHE_VERSION) return false;
  if (typeof obj.lastSyncedAt !== 'number' || !Number.isFinite(obj.lastSyncedAt)) return false;
  if (!Array.isArray(obj.stores) || !Array.isArray(obj.nodes) || !Array.isArray(obj.edges)) return false;
  return true;
}

export function isSnapshotStale(snapshot: CachedVenueSnapshot, ttlMs = DEFAULT_STALE_TTL_MS, now = Date.now()): boolean {
  return now - snapshot.lastSyncedAt > ttlMs;
}

export function saveVenueSnapshot(data: Omit<CachedVenueSnapshot, 'version' | 'lastSyncedAt'>, now = Date.now()): CachedVenueSnapshot {
  const snapshot: CachedVenueSnapshot = {
    version: OFFLINE_CACHE_VERSION,
    lastSyncedAt: now,
    ...data,
  };
  try {
    localStorage.setItem(OFFLINE_VENUE_CACHE_KEY, JSON.stringify(snapshot));
  } catch (err) {
    console.warn('Could not persist offline venue snapshot:', err);
  }
  return snapshot;
}

export function loadVenueSnapshot(): CachedVenueSnapshot | null {
  try {
    const raw = localStorage.getItem(OFFLINE_VENUE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidVenueSnapshot(parsed)) {
      localStorage.removeItem(OFFLINE_VENUE_CACHE_KEY);
      return null;
    }
    return parsed;
  } catch {
    try {
      localStorage.removeItem(OFFLINE_VENUE_CACHE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function clearVenueSnapshot(): void {
  try {
    localStorage.removeItem(OFFLINE_VENUE_CACHE_KEY);
  } catch {
    // ignore
  }
}

// ── Offline Sync Queue ────────────────────────────────────────────────────────

export function loadOfflineQueue(): QueuedAction[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(queue: QueuedAction[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch (err) {
    console.warn('Could not persist offline queue:', err);
  }
}

/**
 * Enqueues an action while preventing duplicates via `dedupeKey`.
 */
export function enqueueOfflineAction(
  action: Omit<QueuedAction, 'id' | 'createdAt' | 'attempts'>
): QueuedAction[] {
  const current = loadOfflineQueue();
  const alreadyQueued = current.some((item) => item.dedupeKey === action.dedupeKey);
  if (alreadyQueued) {
    return current;
  }
  const next: QueuedAction[] = [
    ...current.slice(-99), // cap at 100 queued items
    {
      ...action,
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
      attempts: 0,
    },
  ];
  saveOfflineQueue(next);
  return next;
}

/**
 * Flushes queued actions using the provided async sender.
 * Retains failed items (incrementing attempts, dropping after 5 failures).
 */
export async function flushOfflineQueue(
  sender: (action: QueuedAction) => Promise<void>
): Promise<{ synced: number; failed: number; remaining: number }> {
  const queue = loadOfflineQueue();
  if (queue.length === 0) {
    return { synced: 0, failed: 0, remaining: 0 };
  }

  let synced = 0;
  let failed = 0;
  const remaining: QueuedAction[] = [];

  for (const item of queue) {
    try {
      await sender(item);
      synced += 1;
    } catch {
      failed += 1;
      if (item.attempts + 1 < 5) {
        remaining.push({ ...item, attempts: item.attempts + 1 });
      }
    }
  }

  saveOfflineQueue(remaining);
  return { synced, failed, remaining: remaining.length };
}
