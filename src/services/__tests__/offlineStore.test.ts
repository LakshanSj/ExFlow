import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  OFFLINE_CACHE_VERSION,
  OFFLINE_VENUE_CACHE_KEY,
  OFFLINE_QUEUE_KEY,
  saveVenueSnapshot,
  loadVenueSnapshot,
  clearVenueSnapshot,
  isSnapshotStale,
  enqueueOfflineAction,
  loadOfflineQueue,
  flushOfflineQueue,
} from '../offlineStore';
import { calculateShortestPathBetweenCoordinates, getDistance } from '../../utils/dijkstra';
import { buildCalibrationUrl } from '../../utils/qrCodeGenerator';
import type { NavigationNode, NavigationEdge, Store } from '../../lib/supabase';

// Lightweight localStorage mock for Node Vitest environment
const storageMap = new Map<string, string>();
const localStorageMock = {
  getItem: (k: string) => storageMap.get(k) ?? null,
  setItem: (k: string, v: string) => { storageMap.set(k, v); },
  removeItem: (k: string) => { storageMap.delete(k); },
  clear: () => { storageMap.clear(); },
};
vi.stubGlobal('localStorage', localStorageMock);

const sampleNodes: NavigationNode[] = [
  { id: 'n1', label: 'Main Gate', latitude: 6.5354, longitude: 80.4008, floor: '1', type: 'entrance', store_id: null, created_at: '' },
  { id: 'n2', label: 'Hallway', latitude: 6.5355, longitude: 80.4010, floor: '1', type: 'path', store_id: null, created_at: '' },
  { id: 'n3', label: 'Tech Booth', latitude: 6.5356, longitude: 80.4012, floor: '1', type: 'store', store_id: 's1', created_at: '' },
];

const sampleEdges: NavigationEdge[] = [
  { id: 'e1', from_node_id: 'n1', to_node_id: 'n2', distance: 25, is_bidirectional: true, created_at: '' },
  { id: 'e2', from_node_id: 'n2', to_node_id: 'n3', distance: 25, is_bidirectional: true, created_at: '' },
];

const sampleStores: Store[] = [
  {
    id: 's1',
    name: 'Tech Booth',
    description: 'Robotics showcase',
    logo_url: null,
    category_id: null,
    exhibition_id: null,
    floor: '1',
    opening_time: '09:00:00',
    closing_time: '21:00:00',
    latitude: 6.5356,
    longitude: 80.4012,
    phone: null,
    email: null,
    website: null,
    is_active: true,
    created_by: null,
    store_admin_id: null,
    created_at: '',
    updated_at: '',
  },
];

describe('offlineStore & offline navigation reliability', () => {
  beforeEach(() => {
    storageMap.clear();
  });

  it('persists and loads cached venue data for offline startup', () => {
    const saved = saveVenueSnapshot({ stores: sampleStores, nodes: sampleNodes, edges: sampleEdges }, 1000);
    expect(saved.version).toBe(OFFLINE_CACHE_VERSION);

    const loaded = loadVenueSnapshot();
    expect(loaded).not.toBeNull();
    expect(loaded!.stores).toHaveLength(1);
    expect(loaded!.nodes).toHaveLength(3);
    expect(loaded!.edges).toHaveLength(2);
  });

  it('rejects outdated cache versions and invalid JSON payloads', () => {
    localStorage.setItem(
      OFFLINE_VENUE_CACHE_KEY,
      JSON.stringify({ version: 999, lastSyncedAt: Date.now(), stores: [], nodes: [], edges: [] })
    );
    expect(loadVenueSnapshot()).toBeNull();
    expect(localStorage.getItem(OFFLINE_VENUE_CACHE_KEY)).toBeNull();

    localStorage.setItem(OFFLINE_VENUE_CACHE_KEY, '{invalid-json');
    expect(loadVenueSnapshot()).toBeNull();
  });

  it('detects stale venue snapshots accurately', () => {
    const now = 10_000_000;
    const fresh = saveVenueSnapshot({ stores: sampleStores, nodes: sampleNodes, edges: sampleEdges }, now - 1000);
    expect(isSnapshotStale(fresh, 60_000, now)).toBe(false);

    const stale = saveVenueSnapshot({ stores: sampleStores, nodes: sampleNodes, edges: sampleEdges }, now - 120_000);
    expect(isSnapshotStale(stale, 60_000, now)).toBe(true);
    clearVenueSnapshot();
    expect(loadVenueSnapshot()).toBeNull();
  });

  it('queues offline actions without duplicates and syncs on reconnection', async () => {
    enqueueOfflineAction({
      dedupeKey: 'store_view:s1:Tech Booth',
      kind: 'analytics_event',
      payload: { event_type: 'store_view', target_id: 's1', target_name: 'Tech Booth', metadata: {}, user_id: null },
    });
    // Duplicate dedupeKey should not create a second item
    enqueueOfflineAction({
      dedupeKey: 'store_view:s1:Tech Booth',
      kind: 'analytics_event',
      payload: { event_type: 'store_view', target_id: 's1', target_name: 'Tech Booth', metadata: {}, user_id: null },
    });
    enqueueOfflineAction({
      dedupeKey: 'route_calculation:n3:Tech Booth',
      kind: 'analytics_event',
      payload: { event_type: 'route_calculation', target_id: 'n3', target_name: 'Tech Booth', metadata: {}, user_id: null },
    });

    expect(loadOfflineQueue()).toHaveLength(2);

    // Simulate partial sync failure on second item
    let call = 0;
    const res1 = await flushOfflineQueue(async () => {
      call += 1;
      if (call === 2) throw new Error('Network timeout');
    });
    expect(res1.synced).toBe(1);
    expect(res1.failed).toBe(1);
    expect(res1.remaining).toBe(1);

    // Reconnection succeeds for remaining item
    const res2 = await flushOfflineQueue(async () => {});
    expect(res2.synced).toBe(1);
    expect(res2.remaining).toBe(0);
    expect(localStorage.getItem(OFFLINE_QUEUE_KEY)).toBe('[]');
  });

  it('computes Dijkstra route and QR localization offline from cached graph', () => {
    saveVenueSnapshot({ stores: sampleStores, nodes: sampleNodes, edges: sampleEdges });
    const cached = loadVenueSnapshot()!;

    const qrUrl = buildCalibrationUrl(
      { id: cached.nodes[0].id, name: cached.nodes[0].label, type: 'entrance', latitude: cached.nodes[0].latitude, longitude: cached.nodes[0].longitude, floor: '1' },
      'https://exnav.local'
    );
    const parsed = new URL(qrUrl);
    const qrLat = parseFloat(parsed.searchParams.get('lat')!);
    const qrLng = parseFloat(parsed.searchParams.get('lng')!);

    const route = calculateShortestPathBetweenCoordinates(
      qrLat,
      qrLng,
      cached.stores[0].latitude!,
      cached.stores[0].longitude!,
      cached.nodes,
      cached.edges
    );

    expect(route.length).toBeGreaterThanOrEqual(2);
    const totalDist = getDistance(route[0].latitude, route[0].longitude, route[route.length - 1].latitude, route[route.length - 1].longitude);
    expect(totalDist).toBeGreaterThan(0);
  });
});
