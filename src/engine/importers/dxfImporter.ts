import type { IndoorFeatureType } from '../../lib/supabase';

export interface ParsedDxfFeature {
  featureType: IndoorFeatureType;
  layerName: string;
  closed: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface DxfParseResult {
  features: ParsedDxfFeature[];
  widthMeters: number;
  heightMeters: number;
}

function classifyLayer(layerName: string, closed: boolean): IndoorFeatureType {
  const upper = layerName.toUpperCase();
  if (upper.includes('WALL') || upper.includes('STRUCT')) return 'wall';
  if (upper.includes('CORRIDOR') || upper.includes('AISLE') || upper.includes('WALK')) return 'corridor';
  if (upper.includes('ROOM') || upper.includes('HALL')) return 'room';
  if (upper.includes('FACIL') || upper.includes('WC') || upper.includes('REST')) return 'facility';
  if (upper.includes('ZONE') || upper.includes('AREA')) return 'zone';
  return closed ? 'booth' : 'wall';
}

/**
 * Lightweight ASCII DXF parser for LINE and LWPOLYLINE entities.
 * Normalizes extracted coordinates so the minimum corner sits at (0, 0)
 * in meters (preserving aspect ratio, scaling to targetWidthMeters if provided).
 */
export function parseAsciiDxf(
  dxfText: string,
  targetWidthMeters?: number
): DxfParseResult {
  const lines = dxfText.replace(/\r\n/g, '\n').split('\n');
  const rawFeatures: ParsedDxfFeature[] = [];

  let i = 0;
  let inEntities = false;

  const readPair = (): { code: number; value: string } | null => {
    if (i + 1 >= lines.length) return null;
    const code = parseInt(lines[i].trim(), 10);
    const value = lines[i + 1].trim();
    i += 2;
    return { code, value };
  };

  while (i + 1 < lines.length) {
    const pair = readPair();
    if (!pair) break;

    if (pair.code === 2 && pair.value === 'ENTITIES') {
      inEntities = true;
      continue;
    }
    if (inEntities && pair.code === 0 && pair.value === 'ENDSEC') {
      break;
    }
    if (!inEntities) continue;

    if (pair.code === 0 && pair.value === 'LINE') {
      let layer = 'WALL';
      let x1 = 0;
      let y1 = 0;
      let x2 = 0;
      let y2 = 0;
      while (i + 1 < lines.length) {
        const nextCode = parseInt(lines[i].trim(), 10);
        if (nextCode === 0) break;
        const p = readPair()!;
        if (p.code === 8) layer = p.value;
        else if (p.code === 10) x1 = parseFloat(p.value) || 0;
        else if (p.code === 20) y1 = parseFloat(p.value) || 0;
        else if (p.code === 11) x2 = parseFloat(p.value) || 0;
        else if (p.code === 21) y2 = parseFloat(p.value) || 0;
      }
      rawFeatures.push({
        featureType: classifyLayer(layer, false),
        layerName: layer,
        closed: false,
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ],
      });
    } else if (pair.code === 0 && pair.value === 'LWPOLYLINE') {
      let layer = 'BOOTH';
      let closed = false;
      const pts: Array<{ x: number; y: number }> = [];
      let pendingX: number | null = null;
      while (i + 1 < lines.length) {
        const nextCode = parseInt(lines[i].trim(), 10);
        if (nextCode === 0) break;
        const p = readPair()!;
        if (p.code === 8) layer = p.value;
        else if (p.code === 70) closed = (parseInt(p.value, 10) & 1) === 1;
        else if (p.code === 10) pendingX = parseFloat(p.value) || 0;
        else if (p.code === 20 && pendingX !== null) {
          pts.push({ x: pendingX, y: parseFloat(p.value) || 0 });
          pendingX = null;
        }
      }
      if (pts.length >= 2) {
        rawFeatures.push({
          featureType: classifyLayer(layer, closed),
          layerName: layer,
          closed,
          points: pts,
        });
      }
    }
  }

  if (rawFeatures.length === 0) {
    return { features: [], widthMeters: 60, heightMeters: 40 };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const f of rawFeatures) {
    for (const pt of f.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const rawWidth = Math.max(1e-6, maxX - minX);
  const rawHeight = Math.max(1e-6, maxY - minY);
  const scale = targetWidthMeters && targetWidthMeters > 0 ? targetWidthMeters / rawWidth : 1;

  // Flip Y so top-left in local floor-plan meters matches CAD top edge
  const normalized: ParsedDxfFeature[] = rawFeatures.map((f) => ({
    ...f,
    points: f.points.map((pt) => ({
      x: Math.round((pt.x - minX) * scale * 1000) / 1000,
      y: Math.round((maxY - pt.y) * scale * 1000) / 1000,
    })),
  }));

  return {
    features: normalized,
    widthMeters: Math.round(rawWidth * scale * 100) / 100,
    heightMeters: Math.round(rawHeight * scale * 100) / 100,
  };
}
