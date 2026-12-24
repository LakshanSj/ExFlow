import { describe, it, expect } from 'vitest';
import { buildFloorPlanStoragePath } from '../indoorMapService';

describe('buildFloorPlanStoragePath', () => {
  it('separates assets by organization, venue, building, and floor and sanitizes filename', () => {
    const path = buildFloorPlanStoragePath({
      organizationId: 'org-123',
      venueId: 'ven-456',
      buildingId: 'bld-789',
      floorId: 'flr-001',
      fileName: 'Hall A (Ground)!.svg',
    });

    expect(path).toMatch(
      /^organizations\/org-123\/venues\/ven-456\/buildings\/bld-789\/floors\/flr-001\/\d+_Hall_A__Ground__.svg$/
    );
  });

  it('uses unassigned-org fallback when organizationId is null', () => {
    const path = buildFloorPlanStoragePath({
      organizationId: null,
      venueId: 'ven-1',
      buildingId: 'bld-1',
      floorId: 'flr-1',
      fileName: 'plan.png',
    });
    expect(path.startsWith('organizations/unassigned-org/venues/ven-1/')).toBe(true);
  });
});
