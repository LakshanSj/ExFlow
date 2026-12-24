import L from 'leaflet';
import type { IndoorFeature, IndoorFeatureType, VenueFloor } from '../../lib/supabase';
import { metersToLatLng, type FloorCalibration } from '../../engine/coordinates/indoorTransform';

const FEATURE_STYLES: Record<
  IndoorFeatureType,
  { color: string; fillColor: string; weight: number; fillOpacity: number; dashArray?: string }
> = {
  wall: { color: '#111111', fillColor: '#111111', weight: 4, fillOpacity: 0 },
  room: { color: '#111111', fillColor: '#E5E7EB', weight: 2, fillOpacity: 0.35 },
  corridor: {
    color: '#D97706',
    fillColor: '#FEF3C7',
    weight: 2,
    fillOpacity: 0.28,
    dashArray: '4 4',
  },
  booth: { color: '#E83E18', fillColor: '#E83E18', weight: 2, fillOpacity: 0.18 },
  zone: { color: '#0D9488', fillColor: '#0D9488', weight: 2, fillOpacity: 0.12 },
  facility: { color: '#2563EB', fillColor: '#2563EB', weight: 2, fillOpacity: 0.2 },
  entrance: { color: '#0D9488', fillColor: '#0D9488', weight: 2, fillOpacity: 0.25 },
  exit: { color: '#059669', fillColor: '#059669', weight: 2, fillOpacity: 0.25 },
  emergency: { color: '#E11D48', fillColor: '#E11D48', weight: 2, fillOpacity: 0.25 },
  stairs: { color: '#D97706', fillColor: '#F59E0B', weight: 2, fillOpacity: 0.25 },
  elevator: { color: '#0284C7', fillColor: '#38BDF8', weight: 2, fillOpacity: 0.25 },
  escalator: { color: '#0891B2', fillColor: '#22D3EE', weight: 2, fillOpacity: 0.25 },
  label: { color: '#666666', fillColor: '#666666', weight: 1, fillOpacity: 0 },
};

export function floorToCalibration(
  floor: VenueFloor | null | undefined,
  fallbackCenter: [number, number]
): FloorCalibration {
  if (floor && floor.origin_lat != null && floor.origin_lng != null) {
    return {
      widthMeters: floor.width_meters,
      heightMeters: floor.height_meters,
      originLat: floor.origin_lat,
      originLng: floor.origin_lng,
      rotationDeg: floor.rotation_deg ?? 0,
    };
  }
  return {
    widthMeters: 60,
    heightMeters: 40,
    originLat: fallbackCenter[0],
    originLng: fallbackCenter[1],
    rotationDeg: 0,
  };
}

/**
 * Renders IndoorFeature geometries onto a Leaflet LayerGroup.
 * Supports polylines (walls) and polygons (booths, rooms, corridors, zones, facilities).
 */
export function renderVectorFeatures(
  targetLayer: L.LayerGroup,
  features: IndoorFeature[],
  calibration: FloorCalibration,
  options?: {
    selectedFeatureId?: string | null;
    highlightedStoreId?: string | null;
    zoomLevel?: number;
    onSelectFeature?: (feature: IndoorFeature) => void;
    showLabels?: boolean;
  }
): void {
  targetLayer.clearLayers();
  if (!features.length) return;

  const zoom = options?.zoomLevel ?? 19;

  for (const feat of features) {
    // Progressive detail by zoom level: hide dense booths/facilities below zoom 18
    if (
      zoom < 18 &&
      (feat.feature_type === 'booth' ||
        feat.feature_type === 'facility' ||
        feat.feature_type === 'label')
    ) {
      continue;
    }

    const pts = feat.geometry_meters?.points ?? [];
    if (pts.length < 2) continue;

    const latLngs: L.LatLngTuple[] = pts.map((p) => {
      const geo = metersToLatLng({ x: p.x, y: p.y }, calibration);
      return [geo.lat, geo.lng];
    });

    const baseStyle = FEATURE_STYLES[feat.feature_type] ?? FEATURE_STYLES.booth;
    const isSelected =
      options?.selectedFeatureId === feat.id ||
      (options?.highlightedStoreId != null && feat.store_id === options.highlightedStoreId);

    const pathOptions: L.PolylineOptions = {
      color: feat.style?.stroke ?? (isSelected ? '#E83E18' : baseStyle.color),
      fillColor: feat.style?.fill ?? (isSelected ? '#E83E18' : baseStyle.fillColor),
      weight: isSelected ? baseStyle.weight + 2 : (feat.style?.strokeWidth ?? baseStyle.weight),
      fillOpacity: isSelected ? 0.38 : (feat.style?.opacity ?? baseStyle.fillOpacity),
      dashArray: baseStyle.dashArray,
    };

    const layer =
      feat.feature_type === 'wall' || feat.geometry_meters.type === 'polyline'
        ? L.polyline(latLngs, pathOptions)
        : L.polygon(latLngs, pathOptions);

    if (options?.showLabels !== false && feat.label && zoom >= 19) {
      layer.bindTooltip(feat.label, {
        direction: 'center',
        className: 'exflow-vector-label',
      });
    }

    if (options?.onSelectFeature) {
      layer.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        options.onSelectFeature?.(feat);
      });
    }

    layer.addTo(targetLayer);
  }
}
