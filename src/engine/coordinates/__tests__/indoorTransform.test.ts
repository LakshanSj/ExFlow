import { describe, it, expect } from 'vitest';
import {
  metersToPixel,
  pixelToMeters,
  metersToLatLng,
  latLngToMeters,
  computeFloorCornerBounds,
  calibrateFloorFromTwoGeoPoints,
  calibrateFloorFromReferenceDistance,
  validateCalibration,
  type FloorCalibration,
} from '../indoorTransform';

describe('indoorTransform coordinate engine', () => {
  const sampleCal: FloorCalibration = {
    widthMeters: 80,
    heightMeters: 50,
    originLat: 6.9271,
    originLng: 79.8612,
    rotationDeg: 25,
  };

  it('round-trips local meters to pixel coordinates accurately', () => {
    const px = metersToPixel({ x: 20, y: 12.5 }, 80, 50, 1600, 1000);
    expect(px.px).toBeCloseTo(400, 5);
    expect(px.py).toBeCloseTo(250, 5);

    const m = pixelToMeters(px, 80, 50, 1600, 1000);
    expect(m.x).toBeCloseTo(20, 5);
    expect(m.y).toBeCloseTo(12.5, 5);
  });

  it('round-trips local metric coordinates through WGS84 with rotation', () => {
    const pt = { x: 34.5, y: 19.2 };
    const geo = metersToLatLng(pt, sampleCal);
    const back = latLngToMeters(geo, sampleCal);

    expect(back.x).toBeCloseTo(pt.x, 2);
    expect(back.y).toBeCloseTo(pt.y, 2);
  });

  it('computes valid rotated corner bounds', () => {
    const corners = computeFloorCornerBounds(sampleCal);
    expect(corners.topLeft.lat).toBeCloseTo(sampleCal.originLat, 6);
    expect(corners.topLeft.lng).toBeCloseTo(sampleCal.originLng, 6);
    const [[south, west], [north, east]] = corners.leafletBounds;
    expect(north).toBeGreaterThan(south);
    expect(east).toBeGreaterThan(west);
  });

  it('calibrates floor scale, origin, and rotation from two geo reference points', () => {
    // Generate synthetic ground-truth points from a known calibration
    const truth: FloorCalibration = {
      widthMeters: 100,
      heightMeters: 50,
      originLat: 6.535472,
      originLng: 80.401,
      rotationDeg: -30,
    };
    const geoA = metersToLatLng({ x: 10, y: 10 }, truth);
    const geoB = metersToLatLng({ x: 90, y: 40 }, truth);

    const solved = calibrateFloorFromTwoGeoPoints(
      { u: 0.1, v: 0.2 },
      geoA,
      { u: 0.9, v: 0.8 },
      geoB,
      2.0
    );

    expect(solved.widthMeters).toBeCloseTo(100, 0);
    expect(solved.heightMeters).toBeCloseTo(50, 0);
    expect(solved.rotationDeg).toBeCloseTo(-30, 0);
    expect(solved.originLat).toBeCloseTo(truth.originLat, 5);
    expect(solved.originLng).toBeCloseTo(truth.originLng, 5);
  });

  it('calibrates floor dimensions from a known reference distance while preserving aspect ratio', () => {
    // 2:1 floor plan, reference points span 50% of width horizontally (u=0.25 -> u=0.75) = 40m
    // => full width must be 80m, height = 40m
    const cal = calibrateFloorFromReferenceDistance(
      { u: 0.25, v: 0.5 },
      { u: 0.75, v: 0.5 },
      40,
      2.0,
      { lat: 6.535, lng: 80.401 },
      15
    );
    expect(cal.widthMeters).toBeCloseTo(80, 2);
    expect(cal.heightMeters).toBeCloseTo(40, 2);
    expect(cal.rotationDeg).toBe(15);
  });

  it('validates calibration geometry and emits warnings/errors appropriately', () => {
    const tooClose = validateCalibration(sampleCal, { u: 0.5, v: 0.5 }, { u: 0.51, v: 0.51 });
    expect(tooClose.valid).toBe(false);
    expect(tooClose.errors.length).toBeGreaterThan(0);

    const ok = validateCalibration(sampleCal, { u: 0.1, v: 0.1 }, { u: 0.9, v: 0.9 });
    expect(ok.valid).toBe(true);
    expect(ok.errors).toEqual([]);
  });
});
