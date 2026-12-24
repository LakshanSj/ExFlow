import { describe, it, expect } from 'vitest';
import { sanitizeSvgContent } from '../importers/svgSanitizer';
import {
  calibrateFloorFromTwoGeoPoints,
  metersToLatLng,
  validateCalibration,
} from '../coordinates/indoorTransform';
import { validateIndoorMap } from '../validation/mapValidator';
import {
  calculateShortestPath,
  calculateShortestPathBetweenCoordinates,
  estimateRouteEta,
  generateTurnInstructions,
} from '../../utils/dijkstra';
import type {
  FloorConnector,
  IndoorFeature,
  NavigationEdge,
  NavigationNode,
  Store,
  VenueFloor,
} from '../../lib/supabase';

describe('Universal Indoor Mapping — End-to-End Integration', () => {
  it('connects SVG sanitization -> 2-point calibration -> validation -> multi-floor accessible routing & ETA', () => {
    // 1. Sanitize floor-plan SVG
    const svg = sanitizeSvgContent(
      '<svg viewBox="0 0 1000 500" onload="evil()"><rect x="0" y="0" width="1000" height="500" fill="#fff"/></svg>'
    );
    expect(svg.svgText).not.toContain('onload');
    expect(svg.viewBoxWidth).toBe(1000);
    expect(svg.viewBoxHeight).toBe(500);

    // 2. Calibrate 2 floors (80m x 40m)
    const truth = {
      widthMeters: 80,
      heightMeters: 40,
      originLat: 6.535,
      originLng: 80.401,
      rotationDeg: 0,
    };
    const geoA = metersToLatLng({ x: 8, y: 4 }, truth);
    const geoB = metersToLatLng({ x: 72, y: 36 }, truth);
    const cal = calibrateFloorFromTwoGeoPoints(
      { u: 0.1, v: 0.1 },
      geoA,
      { u: 0.9, v: 0.9 },
      geoB,
      svg.viewBoxWidth / svg.viewBoxHeight
    );
    const calCheck = validateCalibration(cal, { u: 0.1, v: 0.1 }, { u: 0.9, v: 0.9 });
    expect(calCheck.valid).toBe(true);

    const floor1: VenueFloor = {
      id: 'f1',
      building_id: 'b1',
      exhibition_id: 'ex1',
      label: 'Ground Floor',
      level_index: 0,
      asset_url: svg.dataUrl,
      asset_type: 'svg',
      width_meters: cal.widthMeters,
      height_meters: cal.heightMeters,
      origin_lat: cal.originLat,
      origin_lng: cal.originLng,
      rotation_deg: cal.rotationDeg,
      bounds_geojson: null,
      created_at: '',
      updated_at: '',
    };
    const floor2: VenueFloor = { ...floor1, id: 'f2', label: 'Level 2', level_index: 1 };

    const store: Store = {
      id: 'st-1',
      name: 'AI Robotics Booth',
      description: null,
      logo_url: null,
      category_id: null,
      exhibition_id: 'ex1',
      floor: '2',
      latitude: null,
      longitude: null,
      opening_time: null,
      closing_time: null,
      is_active: true,
      phone: null,
      email: null,
      website: null,
      created_by: null,
      store_admin_id: null,
      created_at: '',
      updated_at: '',
    };

    const features: IndoorFeature[] = [
      {
        id: 'booth-1',
        floor_id: 'f2',
        exhibition_id: 'ex1',
        feature_type: 'booth',
        label: 'B-201',
        geometry_meters: {
          type: 'polygon',
          points: [
            { x: 50, y: 10 },
            { x: 56, y: 10 },
            { x: 56, y: 16 },
            { x: 50, y: 16 },
          ],
        },
        style: null,
        store_id: 'st-1',
        created_at: '',
        updated_at: '',
      },
    ];

    const pEnt = metersToLatLng({ x: 5, y: 20 }, cal);
    const pElev = metersToLatLng({ x: 25, y: 20 }, cal);
    const pBooth = metersToLatLng({ x: 53, y: 13 }, cal);

    const nodes: NavigationNode[] = [
      {
        id: 'n-ent',
        label: 'Main Entrance',
        latitude: pEnt.lat,
        longitude: pEnt.lng,
        floor: '1',
        floor_id: 'f1',
        type: 'entrance',
        store_id: null,
        created_at: '',
      },
      {
        id: 'n-e1',
        label: 'Elevator F1',
        latitude: pElev.lat,
        longitude: pElev.lng,
        floor: '1',
        floor_id: 'f1',
        type: 'elevator',
        store_id: null,
        created_at: '',
      },
      {
        id: 'n-e2',
        label: 'Elevator F2',
        latitude: pElev.lat,
        longitude: pElev.lng,
        floor: '2',
        floor_id: 'f2',
        type: 'elevator',
        store_id: null,
        created_at: '',
      },
      {
        id: 'n-b1',
        label: 'AI Robotics Booth',
        latitude: pBooth.lat,
        longitude: pBooth.lng,
        floor: '2',
        floor_id: 'f2',
        type: 'store',
        store_id: 'st-1',
        created_at: '',
      },
    ];

    const edges: NavigationEdge[] = [
      { id: 'ed-1', from_node_id: 'n-ent', to_node_id: 'n-e1', distance: 20, is_bidirectional: true, created_at: '' },
      { id: 'ed-2', from_node_id: 'n-e2', to_node_id: 'n-b1', distance: 29, is_bidirectional: true, created_at: '' },
    ];

    const connectors: FloorConnector[] = [
      {
        id: 'c-1',
        venue_id: 'v1',
        exhibition_id: 'ex1',
        from_floor_id: 'f1',
        to_floor_id: 'f2',
        from_node_id: 'n-e1',
        to_node_id: 'n-e2',
        connector_type: 'elevator',
        is_accessible: true,
        is_bidirectional: true,
        is_active: true,
        travel_time_seconds: 30,
        floor_penalty_meters: 15,
        created_at: '',
        updated_at: '',
      },
    ];

    // 3. Validate map
    const report = validateIndoorMap({
      floors: [floor1, floor2],
      features,
      nodes,
      edges,
      stores: [store],
      connectors,
    });
    expect(report.isPublishable).toBe(true);
    expect(report.errors).toEqual([]);

    // 4. Verify no cross-floor 2D shortcut when connectors are omitted
    const disconnected = calculateShortestPathBetweenCoordinates(
      pEnt.lat,
      pEnt.lng,
      pBooth.lat,
      pBooth.lng,
      nodes,
      edges,
      'n-ent',
      'n-b1'
    );
    expect(disconnected).toEqual([]);

    // 5. Route with explicit FloorConnector + accessibleOnly + ETA + turns
    const path = calculateShortestPath('n-ent', 'n-b1', nodes, edges, [], {
      accessibleOnly: true,
      connectors,
    });
    expect(path.map((n) => n.id)).toEqual(['n-ent', 'n-e1', 'n-e2', 'n-b1']);

    const turns = generateTurnInstructions(path, edges, 90);
    expect(turns.some((t) => t.direction === 'floor-change' && t.text.includes('Elevator'))).toBe(true);

    const eta = estimateRouteEta(path, 49, { accessibleOnly: true });
    expect(eta.floorTransitions).toBe(1);
    expect(eta.isEstimate).toBe(true);
  });
});
