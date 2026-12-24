import { describe, it, expect } from 'vitest';
import { calculateShortestPath, generateTurnInstructions, estimateRouteEta } from '../dijkstra';
import type { FloorConnector, NavigationEdge, NavigationNode } from '../../lib/supabase';

const makeNode = (
  id: string,
  lat: number,
  lng: number,
  floor: string,
  type: NavigationNode['type'] = 'path'
): NavigationNode => ({
  id,
  label: id,
  latitude: lat,
  longitude: lng,
  floor,
  type,
  store_id: null,
  created_at: '',
});

const makeEdge = (
  id: string,
  from: string,
  to: string,
  distance: number,
  extra: Partial<NavigationEdge> = {}
): NavigationEdge => ({
  id,
  from_node_id: from,
  to_node_id: to,
  distance,
  is_bidirectional: true,
  created_at: '',
  ...extra,
});

describe('Multi-floor, accessible, and blocked routing', () => {
  const nodes: NavigationNode[] = [
    makeNode('A1', 6.535, 80.401, '1', 'entrance'),
    makeNode('S1', 6.5351, 80.401, '1', 'stairs'),
    makeNode('E1', 6.535, 80.4012, '1', 'elevator'),
    makeNode('S2', 6.5351, 80.401, '2', 'stairs'),
    makeNode('E2', 6.535, 80.4012, '2', 'elevator'),
    makeNode('B2', 6.5351, 80.4012, '2', 'store'),
  ];

  const edges: NavigationEdge[] = [
    makeEdge('e1', 'A1', 'S1', 10),
    makeEdge('e2', 'S1', 'S2', 5, { transition_type: 'stairs', is_accessible: false }),
    makeEdge('e3', 'S2', 'B2', 12),
    makeEdge('e4', 'A1', 'E1', 20),
    makeEdge('e5', 'E1', 'E2', 5, { transition_type: 'elevator', is_accessible: true }),
    makeEdge('e6', 'E2', 'B2', 10),
  ];

  it('uses shorter stairs path by default and switches to elevator when accessibleOnly is true', () => {
    const standard = calculateShortestPath('A1', 'B2', nodes, edges);
    expect(standard.map((n) => n.id)).toEqual(['A1', 'S1', 'S2', 'B2']);

    const accessible = calculateShortestPath('A1', 'B2', nodes, edges, [], { accessibleOnly: true });
    expect(accessible.map((n) => n.id)).toEqual(['A1', 'E1', 'E2', 'B2']);
  });

  it('respects is_blocked edges', () => {
    const blockedEdges = edges.map((e) => (e.id === 'e2' ? { ...e, is_blocked: true } : e));
    const path = calculateShortestPath('A1', 'B2', nodes, blockedEdges);
    expect(path.map((n) => n.id)).toEqual(['A1', 'E1', 'E2', 'B2']);
  });

  it('generates floor-change and relative turn instructions', () => {
    const accessible = calculateShortestPath('A1', 'B2', nodes, edges, [], { accessibleOnly: true });
    const steps = generateTurnInstructions(accessible, edges);
    expect(steps.some((s) => s.direction === 'floor-change' && s.text.includes('Elevator'))).toBe(
      true
    );
    expect(steps[steps.length - 1].direction).toBe('arrive');
  });

  it('routes across explicit FloorConnector entities and computes ETA with floor transition cost', () => {
    const connectors: FloorConnector[] = [
      {
        id: 'conn-1',
        venue_id: 'ven-1',
        exhibition_id: 'ex-1',
        from_floor_id: 'f1',
        to_floor_id: 'f2',
        from_node_id: 'E1',
        to_node_id: 'E2',
        connector_type: 'elevator',
        is_accessible: true,
        is_bidirectional: true,
        is_active: true,
        travel_time_seconds: 35,
        floor_penalty_meters: 12,
        created_at: '',
        updated_at: '',
      },
    ];
    // Remove direct edge e5 so routing relies on FloorConnector conn-1
    const noDirectElevatorEdges = edges.filter((e) => e.id !== 'e5');
    const path = calculateShortestPath('A1', 'B2', nodes, noDirectElevatorEdges, [], {
      accessibleOnly: true,
      connectors,
    });
    expect(path.map((n) => n.id)).toEqual(['A1', 'E1', 'E2', 'B2']);

    const eta = estimateRouteEta(path, 36, { accessibleOnly: true });
    expect(eta.isEstimate).toBe(true);
    expect(eta.floorTransitions).toBe(1);
    expect(eta.estimatedMinutes).toBeGreaterThanOrEqual(2);
  });
});
