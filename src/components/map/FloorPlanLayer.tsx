import L from 'leaflet';
import type { VenueFloor } from '../../lib/supabase';
import { computeFloorCornerBounds } from '../../engine/coordinates/indoorTransform';

/**
 * Renders a calibrated VenueFloor (PNG/JPG/SVG) onto a Leaflet LayerGroup.
 * Uses L.svgOverlay with an inner rotated <image> when rotation_deg is non-zero
 * so Leaflet zoom/pan transforms never clobber the floor-plan rotation.
 */
export function renderFloorPlanOverlay(
  targetLayer: L.LayerGroup,
  floor: VenueFloor | null | undefined,
  opacity = 0.8
): L.Layer | null {
  targetLayer.clearLayers();
  if (!floor || !floor.asset_url || floor.origin_lat == null || floor.origin_lng == null) {
    return null;
  }

  const corners = computeFloorCornerBounds({
    widthMeters: floor.width_meters,
    heightMeters: floor.height_meters,
    originLat: floor.origin_lat,
    originLng: floor.origin_lng,
    rotationDeg: floor.rotation_deg ?? 0,
  });

  const outerBounds = L.latLngBounds(corners.leafletBounds);

  // If rotation is negligible, standard L.imageOverlay is crisp and fast
  const rot = floor.rotation_deg ?? 0;
  if (Math.abs(rot) < 0.25) {
    const overlay = L.imageOverlay(floor.asset_url, outerBounds, {
      opacity,
      interactive: false,
      zIndex: 200,
    });
    overlay.addTo(targetLayer);
    return overlay;
  }

  // For rotated floor plans, wrap <image> in an SVG group inside L.svgOverlay
  const svgNs = 'http://www.w3.org/2000/svg';
  const svgEl = document.createElementNS(svgNs, 'svg');
  svgEl.setAttribute('xmlns', svgNs);
  svgEl.setAttribute('viewBox', '0 0 1000 1000');
  svgEl.setAttribute('preserveAspectRatio', 'none');

  const g = document.createElementNS(svgNs, 'g');
  g.setAttribute('transform', `rotate(${rot} 500 500)`);

  const img = document.createElementNS(svgNs, 'image');
  img.setAttribute('href', floor.asset_url);
  img.setAttribute('x', '0');
  img.setAttribute('y', '0');
  img.setAttribute('width', '1000');
  img.setAttribute('height', '1000');
  img.setAttribute('preserveAspectRatio', 'none');
  img.setAttribute('opacity', String(opacity));

  g.appendChild(img);
  svgEl.appendChild(g);

  const svgOverlay = L.svgOverlay(svgEl, outerBounds, {
    interactive: false,
    zIndex: 200,
  });
  svgOverlay.addTo(targetLayer);
  return svgOverlay;
}
