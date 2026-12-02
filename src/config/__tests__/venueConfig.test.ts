import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_VENUE_CONFIG,
  loadActiveVenueConfig,
  saveActiveVenueConfig,
  resetActiveVenueConfig,
  validateVenueConfig,
} from '../venueConfig';

describe('venueConfig', () => {
  beforeEach(() => {
    resetActiveVenueConfig();
  });

  it('returns the default venue config when none is saved', () => {
    const cfg = loadActiveVenueConfig();
    expect(cfg.venueId).toBe('default-exhibition-venue');
    expect(cfg.venueType).toBe('exhibition');
  });

  it('saves and loads a custom venue configuration', () => {
    const customVenue = {
      ...DEFAULT_VENUE_CONFIG,
      venueId: 'colombo-tech-expo-2026',
      organizationName: 'Colombo Convention Authority',
      venueName: 'Tech Expo 2026',
      venueType: 'convention' as const,
      centerLat: 6.9271,
      centerLng: 79.8612,
    };
    saveActiveVenueConfig(customVenue);
    const loaded = loadActiveVenueConfig();
    expect(loaded.venueId).toBe('colombo-tech-expo-2026');
    expect(loaded.organizationName).toBe('Colombo Convention Authority');
    expect(loaded.centerLat).toBeCloseTo(6.9271, 4);
  });

  it('validates invalid venue configuration fields', () => {
    const errors = validateVenueConfig({
      ...DEFAULT_VENUE_CONFIG,
      venueId: 'Invalid ID!',
      organizationName: '',
      centerLat: 200,
      buildings: [],
    });
    expect(errors.length).toBeGreaterThanOrEqual(4);
  });
});
