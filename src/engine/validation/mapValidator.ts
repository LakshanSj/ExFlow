import type {
  IndoorFeature,
  NavigationEdge,
  NavigationNode,
  Store,
  VenueFloor,
  FloorConnector,
} from '../../lib/supabase';
import { latLngToMeters, type FloorCalibration } from '../coordinates/indoorTransform';

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  id: string;
  severity: ValidationSeverity;
  code: string;
  message: string;
  targetKind?: 'floor' | 'feature' | 'node' | 'edge' | 'connector';
  targetId?: string;
}

export interface MapValidationReport {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  isPublishable: boolean;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

export function validateIndoorMap(input: {
  floors: VenueFloor[];
  features: IndoorFeature[];
  nodes: NavigationNode[];
  edges: NavigationEdge[];
  stores: Store[];
  connectors?: FloorConnector[];
}): MapValidationReport {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const { floors, features, nodes, edges, stores, connectors = [] } = input;
  const storeIds = new Set(stores.map((s) => s.id));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const floorMap = new Map(floors.map((f) => [f.id, f]));

  // 1. Floor calibration & asset checks
  for (const floor of floors) {
    if (floor.asset_type === 'none' || !floor.asset_url) {
      warnings.push({
        id: `floor-no-asset-${floor.id}`,
        severity: 'warning',
        code: 'MISSING_FLOOR_ASSET',
        message: `Floor "${floor.label}" has no uploaded floor-plan image.`,
        targetKind: 'floor',
        targetId: floor.id,
      });
    } else if (
      floor.origin_lat == null ||
      floor.origin_lng == null ||
      floor.width_meters <= 0 ||
      floor.height_meters <= 0
    ) {
      errors.push({
        id: `floor-uncalibrated-${floor.id}`,
        severity: 'error',
        code: 'MISSING_CALIBRATION',
        message: `Floor "${floor.label}" has an asset but is missing geo-calibration.`,
        targetKind: 'floor',
        targetId: floor.id,
      });
    }
  }

  // 2. Feature geometry, duplicate booth labels, and invalid store refs
  const boothLabelsByFloor = new Map<string, Set<string>>();

  for (const feat of features) {
    const pts = feat.geometry_meters?.points ?? [];
    const isPolygon = feat.feature_type !== 'wall' && feat.feature_type !== 'label';
    if ((isPolygon && pts.length < 3) || (!isPolygon && feat.feature_type === 'wall' && pts.length < 2)) {
      errors.push({
        id: `feat-geom-${feat.id}`,
        severity: 'error',
        code: 'INVALID_GEOMETRY',
        message: `${feat.feature_type} "${feat.label || feat.id}" has insufficient vertices.`,
        targetKind: 'feature',
        targetId: feat.id,
      });
    }

    if (feat.store_id && !storeIds.has(feat.store_id)) {
      errors.push({
        id: `feat-store-${feat.id}`,
        severity: 'error',
        code: 'INVALID_STORE_REF',
        message: `Feature "${feat.label || feat.id}" references a missing exhibitor/store.`,
        targetKind: 'feature',
        targetId: feat.id,
      });
    }

    if (feat.feature_type === 'booth' && feat.label) {
      const key = feat.label.trim().toLowerCase();
      const set = boothLabelsByFloor.get(feat.floor_id) ?? new Set<string>();
      if (set.has(key)) {
        errors.push({
          id: `dup-booth-${feat.id}`,
          severity: 'error',
          code: 'DUPLICATE_BOOTH_ID',
          message: `Duplicate booth label "${feat.label}" on the same floor.`,
          targetKind: 'feature',
          targetId: feat.id,
        });
      }
      set.add(key);
      boothLabelsByFloor.set(feat.floor_id, set);
    }
  }

  // 3. Navigation nodes, entrances, connectivity, and reachability
  const connectedNodeIds = new Set<string>();
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => adj.set(n.id, []));

  for (const edge of edges) {
    if (!nodeMap.has(edge.from_node_id) || !nodeMap.has(edge.to_node_id)) continue;
    if (edge.is_blocked) continue;
    connectedNodeIds.add(edge.from_node_id);
    connectedNodeIds.add(edge.to_node_id);
    adj.get(edge.from_node_id)?.push(edge.to_node_id);
    if (edge.is_bidirectional !== false) {
      adj.get(edge.to_node_id)?.push(edge.from_node_id);
    }
  }

  if (nodes.length > 0 && !nodes.some((n) => n.type === 'entrance')) {
    warnings.push({
      id: 'missing-entrance',
      severity: 'warning',
      code: 'MISSING_ENTRANCE',
      message: 'No entrance node is placed on the map.',
    });
  }

  for (const node of nodes) {
    if (!connectedNodeIds.has(node.id)) {
      warnings.push({
        id: `orphan-${node.id}`,
        severity: 'warning',
        code: 'DISCONNECTED_NODE',
        message: `Navigation node "${node.label}" is disconnected from all walkways.`,
        targetKind: 'node',
        targetId: node.id,
      });
    }
    if (node.store_id && !storeIds.has(node.store_id)) {
      errors.push({
        id: `node-store-${node.id}`,
        severity: 'error',
        code: 'INVALID_STORE_REF',
        message: `Node "${node.label}" references a missing exhibitor/store.`,
        targetKind: 'node',
        targetId: node.id,
      });
    }
  }

  // Reachability from entrances
  const entrances = nodes.filter((n) => n.type === 'entrance');
  if (entrances.length > 0) {
    const reachable = new Set<string>();
    const queue = entrances.map((e) => e.id);
    queue.forEach((id) => reachable.add(id));
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const nxt of adj.get(curr) ?? []) {
        if (!reachable.has(nxt)) {
          reachable.add(nxt);
          queue.push(nxt);
        }
      }
    }
    for (const node of nodes) {
      if (node.type === 'store' && !reachable.has(node.id)) {
        warnings.push({
          id: `unreachable-${node.id}`,
          severity: 'warning',
          code: 'UNREACHABLE_DESTINATION',
          message: `Destination "${node.label}" is not reachable from any entrance.`,
          targetKind: 'node',
          targetId: node.id,
        });
      }
    }
  }

  // 4. Floor connectors integrity
  for (const conn of connectors) {
    if (conn.from_floor_id === conn.to_floor_id) {
      errors.push({
        id: `conn-same-floor-${conn.id}`,
        severity: 'error',
        code: 'INVALID_CONNECTOR',
        message: `Connector "${conn.connector_type}" links a floor to itself.`,
        targetKind: 'connector',
        targetId: conn.id,
      });
    }
    if (!nodeMap.has(conn.from_node_id) || !nodeMap.has(conn.to_node_id)) {
      errors.push({
        id: `conn-missing-node-${conn.id}`,
        severity: 'error',
        code: 'INVALID_CONNECTOR',
        message: `Connector "${conn.connector_type}" references a missing navigation node.`,
        targetKind: 'connector',
        targetId: conn.id,
      });
    }
  }

  // 5. Geometric check: edges crossing walls on calibrated floors
  const walls = features.filter((f) => f.feature_type === 'wall' && f.geometry_meters.points.length >= 2);
  if (walls.length > 0) {
    for (const wall of walls) {
      const floor = floorMap.get(wall.floor_id);
      if (!floor || floor.origin_lat == null || floor.origin_lng == null) continue;
      const cal: FloorCalibration = {
        widthMeters: floor.width_meters,
        heightMeters: floor.height_meters,
        originLat: floor.origin_lat,
        originLng: floor.origin_lng,
        rotationDeg: floor.rotation_deg ?? 0,
      };
      const wPts = wall.geometry_meters.points;

      for (const edge of edges) {
        if (edge.is_blocked) continue;
        const nA = nodeMap.get(edge.from_node_id);
        const nB = nodeMap.get(edge.to_node_id);
        if (!nA || !nB) continue;
        if ((nA.floor_id && nA.floor_id !== floor.id) || (nB.floor_id && nB.floor_id !== floor.id)) {
          continue;
        }
        const mA = latLngToMeters({ lat: nA.latitude, lng: nA.longitude }, cal);
        const mB = latLngToMeters({ lat: nB.latitude, lng: nB.longitude }, cal);

        let crossed = false;
        for (let i = 0; i < wPts.length - 1; i++) {
          if (
            segmentsIntersect(
              mA.x,
              mA.y,
              mB.x,
              mB.y,
              wPts[i].x,
              wPts[i].y,
              wPts[i + 1].x,
              wPts[i + 1].y
            )
          ) {
            crossed = true;
            break;
          }
        }
        if (crossed) {
          errors.push({
            id: `edge-cross-wall-${edge.id}-${wall.id}`,
            severity: 'error',
            code: 'EDGE_CROSSES_WALL',
            message: `Walkway "${nA.label} → ${nB.label}" crosses wall "${wall.label || 'Wall'}".`,
            targetKind: 'edge',
            targetId: edge.id,
          });
        }
      }
    }
  }

  return {
    errors,
    warnings,
    isPublishable: errors.length === 0,
  };
}
