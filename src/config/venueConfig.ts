export type VenueType = 'exhibition' | 'school' | 'university' | 'museum' | 'convention' | 'other';
export type MapProvider = 'osm' | 'satellite' | 'custom';

export interface VenueBuildingConfig {
  id: string;
  name: string;
  floors: number;
  zone: string;
}

export interface VenueConfig {
  venueId: string;
  organizationName: string;
  venueName: string;
  venueType: VenueType;
  locationLabel: string;
  centerLat: number;
  centerLng: number;
  defaultZoom: number;
  mapProvider: MapProvider;
  primaryColor: string;
  accentColor: string;
  languages: string[];
  features: {
    enable3DLayer: boolean;
    enableQrLocalization: boolean;
    enableLiveBroadcast: boolean;
  };
  buildings: VenueBuildingConfig[];
  updatedAt?: string;
}

const VENUE_CONFIG_STORAGE_KEY = 'exnav_active_venue_config_v1';
let memoryFallbackConfig: VenueConfig | null = null;

/**
 * Neutral default venue configuration. Organizers customize this via the
 * Venue Onboarding Wizard or venue settings.
 */
export const DEFAULT_VENUE_CONFIG: VenueConfig = {
  venueId: 'default-exhibition-venue',
  organizationName: 'Exhibition Organizer',
  venueName: 'Exhibition Venue',
  venueType: 'exhibition',
  locationLabel: 'Main Exhibition Grounds',
  centerLat: 6.9271,
  centerLng: 79.8612,
  defaultZoom: 18,
  mapProvider: 'osm',
  primaryColor: '#2563EB',
  accentColor: '#14B8A6',
  languages: ['en'],
  features: {
    enable3DLayer: false,
    enableQrLocalization: true,
    enableLiveBroadcast: true,
  },
  buildings: [
    { id: 'bldg-main-hall', name: 'Main Hall', floors: 1, zone: 'Central Zone' },
  ],
};

export function loadActiveVenueConfig(): VenueConfig {
  if (typeof localStorage === 'undefined') {
    return memoryFallbackConfig ?? DEFAULT_VENUE_CONFIG;
  }
  try {
    const raw = localStorage.getItem(VENUE_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_VENUE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<VenueConfig>;
    return {
      ...DEFAULT_VENUE_CONFIG,
      ...parsed,
      features: {
        ...DEFAULT_VENUE_CONFIG.features,
        ...(parsed.features || {}),
      },
      buildings:
        Array.isArray(parsed.buildings) && parsed.buildings.length > 0
          ? parsed.buildings
          : DEFAULT_VENUE_CONFIG.buildings,
    };
  } catch {
    return DEFAULT_VENUE_CONFIG;
  }
}

export function saveActiveVenueConfig(config: VenueConfig): VenueConfig {
  const next: VenueConfig = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  memoryFallbackConfig = next;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(VENUE_CONFIG_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function resetActiveVenueConfig(): VenueConfig {
  memoryFallbackConfig = null;
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(VENUE_CONFIG_STORAGE_KEY);
  }
  return DEFAULT_VENUE_CONFIG;
}

export function validateVenueConfig(config: VenueConfig): string[] {
  const errors: string[] = [];
  if (!config.organizationName.trim()) errors.push('Organization name is required.');
  if (!config.venueName.trim()) errors.push('Venue name is required.');
  if (!config.venueId.trim() || !/^[a-z0-9-]+$/.test(config.venueId.trim())) {
    errors.push('Venue ID must use lowercase letters, numbers, and hyphens only.');
  }
  if (!Number.isFinite(config.centerLat) || config.centerLat < -90 || config.centerLat > 90) {
    errors.push('Center latitude must be between -90 and 90.');
  }
  if (!Number.isFinite(config.centerLng) || config.centerLng < -180 || config.centerLng > 180) {
    errors.push('Center longitude must be between -180 and 180.');
  }
  if (!Number.isFinite(config.defaultZoom) || config.defaultZoom < 10 || config.defaultZoom > 22) {
    errors.push('Default zoom must be between 10 and 22.');
  }
  if (config.buildings.length === 0) {
    errors.push('At least one building or zone must be configured.');
  }
  return errors;
}

/**
 * Resolves a store's map coordinates, falling back to a small ring around
 * the active venue center if coordinates are not yet set.
 */
export function getVenueStoreLocation(
  store: { latitude?: number | null; longitude?: number | null },
  index: number
): { lat: number; lng: number } {
  if (
    typeof store.latitude === 'number' &&
    typeof store.longitude === 'number' &&
    !Number.isNaN(store.latitude) &&
    !Number.isNaN(store.longitude) &&
    (store.latitude !== 0 || store.longitude !== 0)
  ) {
    return { lat: store.latitude, lng: store.longitude };
  }
  const active = loadActiveVenueConfig();
  const angle = (index / 5) * 2 * Math.PI;
  return {
    lat: Number((active.centerLat + 0.00025 * Math.sin(angle)).toFixed(6)),
    lng: Number((active.centerLng + 0.00025 * Math.cos(angle)).toFixed(6)),
  };
}
