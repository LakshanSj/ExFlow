/**
 * Universal Indoor Coordinate & Calibration Engine
 *
 * Authoritative indoor coordinate model: Local Metric Coordinates (meters),
 * where (0, 0) is the top-left origin of a floor plan and +x points East
 * (before rotation) and +y points South (or screen-down in pixels) / North
 * depending on the transform.
 *
 * Convention used here:
 *  - Floor image/SVG space: (0, 0) at top-left, +px right, +py down.
 *  - Local metric space: (x_m, y_m) in [0..width_meters, 0..height_meters],
 *    with (0, 0) at the floor's top-left corner, +x_m right (width), +y_m down (height).
 *  - Geographic WGS84 space: (origin_lat, origin_lng) is the geographic anchor
 *    for local (0, 0), rotated clockwise by `rotation_deg` around the origin.
 */

const EARTH_RADIUS_M = 6371e3;

export interface FloorCalibration {
  widthMeters: number;
  heightMeters: number;
  originLat: number;
  originLng: number;
  rotationDeg: number;
}

export interface LocalMetricPoint {
  x: number;
  y: number;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface PixelPoint {
  px: number;
  py: number;
}

/**
 * Convert local metric (x_m, y_m) to image pixel (px, py).
 */
export function metersToPixel(
  pt: LocalMetricPoint,
  widthMeters: number,
  heightMeters: number,
  imageWidthPx: number,
  imageHeightPx: number
): PixelPoint {
  const safeWm = Math.max(0.001, widthMeters);
  const safeHm = Math.max(0.001, heightMeters);
  return {
    px: (pt.x / safeWm) * imageWidthPx,
    py: (pt.y / safeHm) * imageHeightPx,
  };
}

/**
 * Convert image pixel (px, py) to local metric (x_m, y_m).
 */
export function pixelToMeters(
  pt: PixelPoint,
  widthMeters: number,
  heightMeters: number,
  imageWidthPx: number,
  imageHeightPx: number
): LocalMetricPoint {
  const safeWpx = Math.max(1, imageWidthPx);
  const safeHpx = Math.max(1, imageHeightPx);
  return {
    x: (pt.px / safeWpx) * widthMeters,
    y: (pt.py / safeHpx) * heightMeters,
  };
}

/**
 * Convert local metric (x_m, y_m) on a calibrated floor plan to WGS84 (lat, lng).
 * +x_m goes East and +y_m goes South when rotationDeg = 0; positive rotationDeg
 * rotates the floor plan clockwise on the map.
 */
export function metersToLatLng(
  pt: LocalMetricPoint,
  cal: FloorCalibration
): LatLngPoint {
  const rad = (cal.rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);

  // Rotate (x, y) clockwise in screen/top-down axes into (eastMeters, northMeters)
  const eastMeters = pt.x * cosR - pt.y * sinR;
  const northMeters = -(pt.x * sinR + pt.y * cosR);

  const originLatRad = (cal.originLat * Math.PI) / 180;
  const dLat = (northMeters / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLng =
    (eastMeters / (EARTH_RADIUS_M * Math.max(1e-6, Math.cos(originLatRad)))) *
    (180 / Math.PI);

  return {
    lat: cal.originLat + dLat,
    lng: cal.originLng + dLng,
  };
}

/**
 * Inverse transform: convert WGS84 (lat, lng) to local metric (x_m, y_m).
 */
export function latLngToMeters(
  geo: LatLngPoint,
  cal: FloorCalibration
): LocalMetricPoint {
  const originLatRad = (cal.originLat * Math.PI) / 180;
  const northMeters = ((geo.lat - cal.originLat) * Math.PI) / 180 * EARTH_RADIUS_M;
  const eastMeters =
    ((geo.lng - cal.originLng) * Math.PI) / 180 *
    EARTH_RADIUS_M *
    Math.max(1e-6, Math.cos(originLatRad));

  const rad = (cal.rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);

  // Unrotate (eastMeters, -northMeters) back into local (x, y)
  const yScreen = -northMeters;
  return {
    x: eastMeters * cosR + yScreen * sinR,
    y: -eastMeters * sinR + yScreen * cosR,
  };
}

/**
 * Compute axis-aligned Leaflet LatLngBounds [[south, west], [north, east]]
 * and all 4 calibrated corner coordinates for a floor plan.
 */
export function computeFloorCornerBounds(cal: FloorCalibration): {
  topLeft: LatLngPoint;
  topRight: LatLngPoint;
  bottomRight: LatLngPoint;
  bottomLeft: LatLngPoint;
  leafletBounds: [[number, number], [number, number]];
} {
  const topLeft = metersToLatLng({ x: 0, y: 0 }, cal);
  const topRight = metersToLatLng({ x: cal.widthMeters, y: 0 }, cal);
  const bottomRight = metersToLatLng({ x: cal.widthMeters, y: cal.heightMeters }, cal);
  const bottomLeft = metersToLatLng({ x: 0, y: cal.heightMeters }, cal);

  const lats = [topLeft.lat, topRight.lat, bottomRight.lat, bottomLeft.lat];
  const lngs = [topLeft.lng, topRight.lng, bottomRight.lng, bottomLeft.lng];

  return {
    topLeft,
    topRight,
    bottomRight,
    bottomLeft,
    leafletBounds: [
      [Math.min(...lats), Math.min(...lngs)],
      [Math.max(...lats), Math.max(...lngs)],
    ],
  };
}

/**
 * 2-Point Affine Calibration:
 * Given two reference points in normalized floor-plan coordinates (u, v in [0..1])
 * and their known WGS84 coordinates (geo1, geo2), computes widthMeters, heightMeters
 * (preserving aspect ratio), originLat, originLng, and rotationDeg.
 */
export function calibrateFloorFromTwoGeoPoints(
  normA: { u: number; v: number },
  geoA: LatLngPoint,
  normB: { u: number; v: number },
  geoB: LatLngPoint,
  aspectRatioWidthOverHeight: number
): FloorCalibration {
  const du = normB.u - normA.u;
  const dv = normB.v - normA.v;

  // Convert geoB relative to geoA into (east, south) meters
  const midLatRad = (((geoA.lat + geoB.lat) / 2) * Math.PI) / 180;
  const eastAB =
    ((geoB.lng - geoA.lng) * Math.PI) / 180 * EARTH_RADIUS_M * Math.max(1e-6, Math.cos(midLatRad));
  const southAB = -(((geoB.lat - geoA.lat) * Math.PI) / 180 * EARTH_RADIUS_M);

  const distGeo = Math.hypot(eastAB, southAB);
  const safeAspect = Math.max(0.05, aspectRatioWidthOverHeight);

  // In metric space with width = W, height = W / aspect:
  // dx = du * W, dy = dv * (W / aspect) = (dv / aspect) * W
  const normVecLen = Math.hypot(du, dv / safeAspect);
  const widthMeters = normVecLen > 1e-6 ? distGeo / normVecLen : 60;
  const heightMeters = widthMeters / safeAspect;

  const dxLocal = du * widthMeters;
  const dyLocal = dv * heightMeters;

  const angleGeo = Math.atan2(southAB, eastAB);
  const angleLocal = Math.atan2(dyLocal, dxLocal);
  const rotationDeg = ((angleGeo - angleLocal) * 180) / Math.PI;

  // Solve for origin (0, 0) from point A:
  // metersToLatLng(localA, origin) === geoA
  const localA: LocalMetricPoint = {
    x: normA.u * widthMeters,
    y: normA.v * heightMeters,
  };
  const zeroOriginCal: FloorCalibration = {
    widthMeters,
    heightMeters,
    originLat: geoA.lat,
    originLng: geoA.lng,
    rotationDeg,
  };
  const offsetFromGeoA = metersToLatLng(localA, zeroOriginCal);
  const originLat = geoA.lat - (offsetFromGeoA.lat - geoA.lat);
  const originLng = geoA.lng - (offsetFromGeoA.lng - geoA.lng);

  return {
    widthMeters: Math.round(widthMeters * 100) / 100,
    heightMeters: Math.round(heightMeters * 100) / 100,
    originLat,
    originLng,
    rotationDeg: Math.round(rotationDeg * 100) / 100,
  };
}

/**
 * Known-Distance Calibration:
 * Given two normalized reference points (u, v in [0..1]) on the floor plan and
 * the real-world physical distance in meters between them, computes widthMeters
 * and heightMeters preserving the floor plan's aspect ratio.
 */
export function calibrateFloorFromReferenceDistance(
  normA: { u: number; v: number },
  normB: { u: number; v: number },
  realDistanceMeters: number,
  aspectRatioWidthOverHeight: number,
  originGeo: LatLngPoint,
  rotationDeg = 0
): FloorCalibration {
  const safeAspect = Math.max(0.05, aspectRatioWidthOverHeight);
  const du = normB.u - normA.u;
  const dv = normB.v - normA.v;
  const normVecLen = Math.hypot(du, dv / safeAspect);

  const widthMeters =
    normVecLen > 1e-6 && realDistanceMeters > 0
      ? realDistanceMeters / normVecLen
      : 60;
  const heightMeters = widthMeters / safeAspect;

  return {
    widthMeters: Math.round(widthMeters * 100) / 100,
    heightMeters: Math.round(heightMeters * 100) / 100,
    originLat: originGeo.lat,
    originLng: originGeo.lng,
    rotationDeg: Math.round(rotationDeg * 100) / 100,
  };
}

export interface CalibrationValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validates calibration parameters and reference-point geometry before saving.
 */
export function validateCalibration(
  cal: FloorCalibration,
  normA: { u: number; v: number },
  normB: { u: number; v: number }
): CalibrationValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const sep = Math.hypot(normB.u - normA.u, normB.v - normA.v);
  if (sep < 0.03) {
    errors.push('Reference points A and B are too close together. Place them near opposite corners.');
  } else if (sep < 0.2) {
    warnings.push('Reference points are fairly close; placing A and B further apart improves accuracy.');
  }

  if (!Number.isFinite(cal.widthMeters) || !Number.isFinite(cal.heightMeters) || cal.widthMeters <= 0 || cal.heightMeters <= 0) {
    errors.push('Computed floor dimensions must be positive finite numbers.');
  } else if (cal.widthMeters < 3 || cal.heightMeters < 3) {
    warnings.push('Floor dimensions are under 3 meters — double-check your reference distance or map pins.');
  } else if (cal.widthMeters > 1500 || cal.heightMeters > 1500) {
    warnings.push('Floor dimensions exceed 1,500 meters — verify reference points A and B match.');
  }

  if (!Number.isFinite(cal.originLat) || !Number.isFinite(cal.originLng)) {
    errors.push('Origin latitude/longitude must be finite coordinates.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
