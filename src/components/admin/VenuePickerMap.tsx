import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Venue } from '../../lib/supabase';
import { MapControlsOverlay } from '../MapControlsOverlay';

const TILE_SOURCES = {
  satellite: {
    url: 'https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    subdomains: ['0', '1', '2', '3'],
    maxZoom: 21,
    maxNativeZoom: 21,
  },
  street: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: ['a', 'b', 'c'],
    maxZoom: 20,
    maxNativeZoom: 19,
  },
};

interface VenuePickerMapProps {
  venues: Venue[];
  selectedVenueId: string;
  onSelectVenue: (venueId: string) => void;
}

export function VenuePickerMap({
  venues,
  selectedVenueId,
  onSelectVenue,
}: VenuePickerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const [tileMode, setTileMode] = useState<'satellite' | 'street'>('satellite');
  const [isFullScreen, setIsFullScreen] = useState(false);

  const selectedVenue = venues.find((v) => v.id === selectedVenueId) || venues[0];
  const initialCenterRef = useRef({
    lat: selectedVenue?.latitude || 6.535472,
    lng: selectedVenue?.longitude || 80.401,
  });

  useEffect(() => {
    if (!containerRef.current) return;

    const { lat: startLat, lng: startLng } = initialCenterRef.current;

    const map = L.map(containerRef.current, {
      center: [startLat, startLng],
      zoom: 17,
      zoomControl: false,
      attributionControl: false,
    });

    const cfg = TILE_SOURCES.satellite;
    const tl = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      maxNativeZoom: cfg.maxNativeZoom,
      subdomains: cfg.subdomains,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tl;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }

    const cfg = TILE_SOURCES[tileMode];
    const tl = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      maxNativeZoom: cfg.maxNativeZoom,
      subdomains: cfg.subdomains,
    }).addTo(map);
    tl.bringToBack();
    tileLayerRef.current = tl;
  }, [tileMode]);

  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    venues.forEach((venue) => {
      if (!Number.isFinite(venue.latitude) || !Number.isFinite(venue.longitude)) return;
      const isSelected = venue.id === selectedVenueId;

      const marker = L.circleMarker([venue.latitude, venue.longitude], {
        radius: isSelected ? 11 : 8,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        fillColor: isSelected ? '#E9411B' : '#111827',
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `${venue.name}${venue.location ? ` · ${venue.location}` : ''}`,
        {
          permanent: isSelected,
          direction: 'top',
          offset: [0, -8],
        }
      );

      marker.on('click', () => {
        onSelectVenue(venue.id);
      });

      markersLayer.addLayer(marker);
    });

    if (selectedVenue && Number.isFinite(selectedVenue.latitude) && Number.isFinite(selectedVenue.longitude)) {
      map.setView([selectedVenue.latitude, selectedVenue.longitude], Math.max(map.getZoom(), 17), {
        animate: true,
      });
    }
  }, [venues, selectedVenueId, selectedVenue, onSelectVenue]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
      <div
        style={
          isFullScreen
            ? {
                position: 'fixed',
                inset: 0,
                zIndex: 99999,
                background: '#0b0f1a',
              }
            : {
                position: 'relative',
                width: '100%',
                height: '260px',
                borderRadius: '8px',
                overflow: 'hidden',
                border: '1px solid #D6D3CB',
              }
        }
      >
        <div ref={containerRef} style={{ width: '100%', height: '100%', zIndex: 1 }} />
        <MapControlsOverlay
          tileMode={tileMode}
          onToggleTileMode={() => setTileMode((m) => (m === 'satellite' ? 'street' : 'satellite'))}
          onZoomIn={() => mapRef.current?.zoomIn()}
          onZoomOut={() => mapRef.current?.zoomOut()}
          isFullScreen={isFullScreen}
          onToggleFullScreen={() => setIsFullScreen((v) => !v)}
          bottom={isFullScreen ? 20 : 12}
          right={isFullScreen ? 20 : 12}
          zIndex={1000}
        />
      </div>
      <div style={{ fontSize: '0.74rem', color: 'var(--admin-text-muted)' }}>
        Click any venue pin on the satellite map to select it, or choose from the dropdown above.
      </div>
    </div>
  );
}
