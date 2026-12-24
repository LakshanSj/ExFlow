import { describe, it, expect } from 'vitest';
import { validateIndoorMap } from '../mapValidator';
import type { IndoorFeature, NavigationEdge, NavigationNode, VenueFloor } from '../../../lib/supabase';

const floor1: VenueFloor = {
  id: 'floor-1',
  building_id: 'bld-1',
  exhibition_id: 'ex-1',
  label: 'Ground Floor',
  level_index: 0,
  asset_url: 'https://example.com/floor.png',
  asset_type: 'png',
  width_meters: 40,
  height_meters: 30,
  origin_lat: 6.535,
  origin_lng: 80.401,
  rotation_deg: 0,
  bounds_geojson: null,
  created_at: '',
  updated_at: '',
};

describe('validateIndoorMap', () => {
  it('detects duplicate booth labels and edges crossing walls', () => {
    const features: IndoorFeature[] = [
      {
        id: 'b1',
        floor_id: 'floor-1',
        exhibition_id: 'ex-1',
        feature_type: 'booth',
        label: 'A-101',
        geometry_meters: {
          type: 'polygon',
          points: [
            { x: 1, y: 1 },
            { x: 4, y: 1 },
            { x: 4, y: 4 },
          ],
        },
        style: null,
        store_id: null,
        created_at: '',
        updated_at: '',
      },
      {
        id: 'b2',
        floor_id: 'floor-1',
        exhibition_id: 'ex-1',
        feature_type: 'booth',
        label: 'a-101',
        geometry_meters: {
          type: 'polygon',
          points: [
            { x: 6, y: 1 },
            { x: 9, y: 1 },
            { x: 9, y: 4 },
          ],
        },
        style: null,
        store_id: null,
        created_at: '',
        updated_at: '',
      },
      {
        id: 'w1',
        floor_id: 'floor-1',
        exhibition_id: 'ex-1',
        feature_type: 'wall',
        label: 'North Wall',
        geometry_meters: {
          type: 'polyline',
          points: [
            { x: 0, y: 10 },
            { x: 40, y: 10 },
          ],
        },
        style: null,
        store_id: null,
        created_at: '',
        updated_at: '',
      },
    ];

    const nodes: NavigationNode[] = [
      {
        id: 'n1',
        label: 'South',
        latitude: 6.53495,
        longitude: 80.40105,
        floor: '1',
        floor_id: 'floor-1',
        type: 'entrance',
        store_id: null,
        created_at: '',
      },
      {
        id: 'n2',
        label: 'North',
        latitude: 6.53485,
        longitude: 80.40105,
        floor: '1',
        floor_id: 'floor-1',
        type: 'store',
        store_id: null,
        created_at: '',
      },
    ];

    const edges: NavigationEdge[] = [
      {
        id: 'e1',
        from_node_id: 'n1',
        to_node_id: 'n2',
        distance: 11,
        is_bidirectional: true,
        created_at: '',
      },
    ];

    const report = validateIndoorMap({
      floors: [floor1],
      features,
      nodes,
      edges,
      stores: [],
    });

    expect(report.isPublishable).toBe(false);
    expect(report.errors.some((e) => e.code === 'DUPLICATE_BOOTH_ID')).toBe(true);
    expect(report.errors.some((e) => e.code === 'EDGE_CROSSES_WALL')).toBe(true);
  });

  it('distinguishes advisory warnings (disconnected node, missing entrance) from blocking errors', () => {
    const nodes: NavigationNode[] = [
      {
        id: 'n1',
        label: 'Lonely Node',
        latitude: 6.535,
        longitude: 80.401,
        floor: '1',
        type: 'path',
        store_id: null,
        created_at: '',
      },
    ];

    const report = validateIndoorMap({
      floors: [floor1],
      features: [],
      nodes,
      edges: [],
      stores: [],
    });

    expect(report.isPublishable).toBe(true);
    expect(report.warnings.some((w) => w.code === 'DISCONNECTED_NODE')).toBe(true);
    expect(report.warnings.some((w) => w.code === 'MISSING_ENTRANCE')).toBe(true);
  });
});
