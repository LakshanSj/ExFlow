import { describe, it, expect } from 'vitest';
import { scopeNodesForExhibition } from '../visitorExhibitionService';
import type { NavigationEdge, NavigationNode } from '../../lib/supabase';

describe('scopeNodesForExhibition', () => {
  const venueId = 'venue-1';
  const exA = { id: 'ex-a', venue_id: venueId, selected_floors: ['Ground Floor'] };
  const exB = { id: 'ex-b', venue_id: venueId, selected_floors: ['Ground Floor'] };

  const nodes: NavigationNode[] = [
    {
      id: 'n-entrance',
      label: 'Main Entrance',
      latitude: 6.535,
      longitude: 80.401,
      floor: 'Ground Floor',
      type: 'entrance',
      store_id: null,
      venue_id: venueId,
      exhibition_id: null,
      created_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'n-store-a',
      label: 'Booth A1',
      latitude: 6.5351,
      longitude: 80.4011,
      floor: 'Ground Floor',
      type: 'store',
      store_id: 'store-a1',
      venue_id: venueId,
      exhibition_id: 'ex-a',
      created_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'n-store-b',
      label: 'Booth B1',
      latitude: 6.5352,
      longitude: 80.4012,
      floor: 'Ground Floor',
      type: 'store',
      store_id: 'store-b1',
      venue_id: venueId,
      exhibition_id: 'ex-b',
      created_at: '2026-12-01T00:00:00Z',
    },
  ];

  const edges: NavigationEdge[] = [
    {
      id: 'e-1',
      from_node_id: 'n-entrance',
      to_node_id: 'n-store-a',
      distance: 10,
      is_bidirectional: true,
      created_at: '2026-12-01T00:00:00Z',
    },
    {
      id: 'e-2',
      from_node_id: 'n-entrance',
      to_node_id: 'n-store-b',
      distance: 12,
      is_bidirectional: true,
      created_at: '2026-12-01T00:00:00Z',
    },
  ];

  it('retains shared venue infrastructure while isolating exhibition-specific store nodes and edges', () => {
    const scopedA = scopeNodesForExhibition(nodes, edges, exA, new Set(['store-a1']));
    expect(scopedA.nodes.map((n) => n.id)).toEqual(['n-entrance', 'n-store-a']);
    expect(scopedA.edges.map((e) => e.id)).toEqual(['e-1']);

    const scopedB = scopeNodesForExhibition(nodes, edges, exB, new Set(['store-b1']));
    expect(scopedB.nodes.map((n) => n.id)).toEqual(['n-entrance', 'n-store-b']);
    expect(scopedB.edges.map((e) => e.id)).toEqual(['e-2']);
  });
});
