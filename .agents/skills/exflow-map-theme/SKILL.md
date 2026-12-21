---
name: exflow-map-theme
description: Standardizes ExFlow's Google Satellite map theme and bottom-right 4-button white map controls across all visitor and admin maps. Use when creating, updating, or styling any Leaflet map component or map overlay controls.
---

# ExFlow Map Theme & Controls

## 1. Purpose and Activation Conditions

Activate this skill whenever you:
- Create a new map view, map picker, or analytics map in ExFlow.
- Modify tile layers, default map themes, zoom behavior, or map control buttons.
- Review or standardize map UI across visitor (`/map`, `/exhibitions/:slug/map`) and admin (`/admin/nodes`, `/admin/create`, `/admin/analytics`, `/admin/stores`, `/admin/facilities`) pages.

## 2. Relevant Repository Files

- `src/components/MapControlsOverlay.tsx`: Shared bottom-right vertical stack of 4 white rounded-square icon buttons.
- `src/components/MapView.tsx`: Main visitor interactive map.
- `src/components/admin/VenueMapEditor.tsx`: Admin 2D navigation graph & satellite map editor (reference visual style).
- `src/components/admin/FormMapPicker.tsx`: Coordinate picker used in exhibition/venue/store forms.
- `src/components/admin/VenuePickerMap.tsx`: Existing-venue pin selector map in `CreateExhibitionPage`.
- `src/pages/admin/AdminAnalyticsPage.tsx`: Live visitor hotspots heatmap.
- `src/components/admin/DrawPathMapPicker.tsx`: Path-drawing map modal.
- `src/components/admin/KmlImportModal.tsx`: KML import preview map.

## 3. Architecture and Implementation Rules

### Tile Theme Standard
- Every map in ExFlow **must default to Google Satellite** (`tileMode = 'satellite'`):
  - **Satellite URL**: `https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}`
  - **Subdomains**: `['0', '1', '2', '3']`
  - **Zoom limits**: `maxZoom: 21`, `maxNativeZoom: 21`
- Street fallback (`tileMode = 'street'`) uses OpenStreetMap:
  - **Street URL**: `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`
  - **Subdomains**: `['a', 'b', 'c']`

### Map Controls Standard
- Always initialize Leaflet with `zoomControl: false` and `attributionControl: false` so Leaflet's default gray top-left zoom buttons do not clash with ExFlow's UI.
- Render `<MapControlsOverlay />` (`src/components/MapControlsOverlay.tsx`) in the bottom-right corner (`bottom: 12`, `right: 12`, or `20` in fullscreen):
  - Vertical stack (`flexDirection: 'column'`, `gap: '6px'`).
  - 4 white rounded-square buttons (`34px × 34px`, `borderRadius: '8px'`, `background: '#FFFFFF'`, `color: '#111827'`, `border: '1px solid #D6D3CB'`, `boxShadow: '0 2px 6px rgba(0,0,0,0.18)'`):
    1. **Map / Satellite toggle** (`MapIcon` when on satellite, `Satellite` when on street)
    2. **Zoom In** (`Plus`)
    3. **Zoom Out** (`Minus`)
    4. **Fullscreen toggle** (`Maximize2` / `Minimize2`)
- Never let a map container collapse to `0px` height inside CSS Grid or Flex layouts — always provide an explicit height or `minHeight` (e.g., `height: '260px'`, `minHeight: '260px'`).

## 4. Step-by-Step Development Workflow

1. Initialize `L.map(containerRef.current, { ..., zoomControl: false, attributionControl: false })`.
2. Add the Google Satellite `L.tileLayer` as the initial base layer and store `tileLayerRef.current`.
3. Add a `tileMode` state (`'satellite' | 'street'`, defaulting to `'satellite'`) and swap `tileLayerRef.current` when `tileMode` changes, calling `tileLayer.bringToBack()`.
4. Render `<MapControlsOverlay />` inside the `position: 'relative'` (or `position: 'fixed'` when fullscreen) wrapper around the map container.
5. Verify in `npm run lint`, `npm run build`, and `npm test`.

## 5. Common Mistakes and Prohibited Changes

- Do NOT leave `zoomControl: true` enabled on Leaflet maps alongside `MapControlsOverlay`.
- Do NOT default any map to OpenStreetMap street tiles (`tileMode = 'street'`) or omit the Google Satellite tile URL.
- Do NOT duplicate custom inline control button markup when `MapControlsOverlay` can be reused.
- Do NOT set `height: '100%'` on a non-fullscreen map wrapper without a sized parent or `minHeight`.

## 6. Testing and Verification Requirements

- Run `npm run lint`, `npm run build`, and `npm test` after any map component edit.
- Visually inspect updated maps in Chrome to confirm Google Satellite tiles load (`mt0..mt3.google.com` 200 OK), the 4 white bottom-right buttons are crisp and clickable, and fullscreen toggles cleanly.

## 7. Definition of Done

- Map defaults to Google Satellite (`maxZoom: 21`).
- Leaflet's default top-left zoom control is disabled (`zoomControl: false`).
- `<MapControlsOverlay />` is rendered in the bottom-right corner with working Satellite/Street, Zoom In, Zoom Out, and Fullscreen actions.
- `npm run lint`, `npm run build`, and `npm test` pass with 0 errors.
