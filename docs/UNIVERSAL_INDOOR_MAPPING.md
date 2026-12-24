# ExFlow Universal Indoor Mapping System

## 1. Architecture Overview
ExFlow separates reusable physical venue infrastructure from exhibition-specific content:
- **Coordinate Engine** (`src/engine/coordinates/indoorTransform.ts`): Authoritative local metric (`x, y` in meters, origin at floor top-left) with affine 2-point WGS84 calibration (`calibrateFloorFromTwoGeoPoints`) and known-distance calibration (`calibrateFloorFromReferenceDistance`).
- **Importers & Validation** (`src/engine/importers/`, `src/engine/validation/mapValidator.ts`):
  - PNG / JPG / WebP raster floor plans
  - Sanitized SVG (`svgSanitizer.ts` strips `<script>`, `<foreignObject>`, `on*`, `javascript:`)
  - Multi-page PDF (`pdfImporter.ts`, lazy-loaded via `pdfjs-dist`, capped at 2400px)
  - ASCII DXF (`dxfImporter.ts` for `LINE` & `LWPOLYLINE`)
  - Placeholder adapter for future `.dwg` (`dwgPlaceholderAdapter`, `isImplemented: false`)
- **Admin Editor** (`src/components/admin/VenueMapEditor.tsx`): Three-panel workspace with layer toggles, drawing tools (walls, corridors, rooms, booths, rectangular booths, stairs/elevators/exits), 0.5m snap-to-grid, undo/redo, live validation (`MapValidationPanel`), and versioned publishing (`PublishWorkflowPanel`).
- **Visitor Map** (`src/pages/MapPage.tsx`, `src/components/MapView.tsx`): Indoor/Outdoor view toggle, progressive zoom detail, calibrated floor-plan overlays, floor switcher (`FloorSwitcherControl`), map legend (`MapLegendControl`), multi-floor transition banners, accessible routing (`accessibleOnly`), and optional spoken/haptic turn guidance.

## 2. Database Schema & Storage
Apply migrations in order:
1. `database/migrations/20261224_universal_indoor_mapping.sql` (`venue_buildings`, `venue_floors`, `indoor_features`, nullable indoor columns on `navigation_nodes`, `navigation_edges`, `stores`)
2. `database/migrations/20261224_universal_indoor_data_architecture.sql` (`map_versions`, `floor_plan_assets`, `floor_connectors`, `can_manage_venue` RLS helper, private `floor-plan-originals` bucket, non-destructive backfill, and `indoor_migration_manual_review` view).

## 3. Positioning Limitations
- Browser Geolocation API (GPS) does **not** provide reliable indoor positioning inside multi-story buildings.
- ExFlow communicates uncertainty when GPS accuracy is poor (`> 20m` via `classifyPositionUncertainty`) and relies on **QR checkpoints** and **manual entrance/checkpoint selection** indoors.
- `src/engine/positioning/types.ts` defines `PositioningProvider` for future BLE, Wi-Fi RTT, UWB, or PDR integrations.
