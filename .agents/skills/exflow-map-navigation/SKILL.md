---
name: exflow-map-navigation
description: >-
  Guides development of ExFlow's 2D/3D maps, venue infrastructure,
  exhibition-scoped navigation, routing algorithms, and map administration. Use
  when modifying map components, navigation nodes, edges, blocks, routes, or
  venue infrastructure.
---

# ExFlow Map & Indoor Navigation

## 1. Purpose and Activation Conditions

Activate this skill when modifying:
- Interactive visitor map & routing (`src/pages/MapPage.tsx`, `src/pages/exhibition/ExhibitionMapPage.tsx`, `src/components/MapView.tsx`).
- Pathfinding, distance, GPS filtering, heading-up rotation, or OSRM routing (`src/utils/dijkstra.ts`, `gpsFilter.ts`, `headingUp.ts`, `osrmRouting.ts`).
- Building/floor extraction, KML import/export, or venue scoping (`src/utils/blocks.ts`, `kmlParser.ts`, `scopeNodesForExhibition` in `src/services/visitorExhibitionService.ts`).
- Admin map & block editors (`src/pages/admin/AdminNodesPage.tsx`, `AdminBlocksPage.tsx`, `src/components/admin/VenueMapEditor.tsx`, `FormMapPicker.tsx`, `DrawPathMapPicker.tsx`, `KmlImportModal.tsx`).

---

## 2. Relevant Repository Files

| File | Responsibility |
| :--- | :--- |
| `src/pages/MapPage.tsx` | Full visitor navigation page (GPS tracking, Kalman filtering, route calculation, turn-by-turn steps, multi-stop tour, floor switching, QR/destination `?to=` & `?toNode=`, optional `scopedExhibition` prop). |
| `src/pages/exhibition/ExhibitionMapPage.tsx` | Wraps `MapPage` with `scopedExhibition` from `useVisitorExhibition()` for `/exhibitions/:slug/map`. |
| `src/components/MapView.tsx` | Leaflet 2D interactive map renderer (Street/Satellite tiles, floor polygons/blocks, store/facility markers, route polylines, heading-up camera rotation). |
| `src/services/visitorExhibitionService.ts` | `scopeNodesForExhibition(allNodes, allEdges, exhibition, exhibitionStoreIds)` — isolates exhibition store nodes while keeping shared venue path/entrance infrastructure. |
| `src/utils/dijkstra.ts` | Equirectangular `getDistance`, `projectPointToSegment`, entrance selection, Dijkstra shortest path, early-turn advancement, and multi-stop tour optimization (`optimizeStallVisitOrderWithExitGate`). |
| `src/utils/blocks.ts` | Building & floor parsing/matching (`extractBlocksFromNodes`, `matchStoreToBlock`, `parseBlockAndFloor`, `formatBlockAndFloor`, `getBlockFloorOptions`). |
| `src/utils/headingUp.ts` | Shortest-angle camera rotation helpers (`calculateShortestRotation`, `calculateReturnToNorthRotation`, `shouldUpdateHeading`, `calculateMovementBearing`). |
| `src/utils/gpsFilter.ts` & `src/utils/osrmRouting.ts` | `GPSKalmanFilter` and `fetchOSRMRoute` for outdoor-to-venue approach segments. |
| `src/utils/kmlParser.ts` & `src/components/admin/KmlImportModal.tsx` | KML import/export (`exportGraphToKML`, `downloadKmlFile`). |
| `src/pages/admin/AdminNodesPage.tsx` & `VenueMapEditor.tsx` | Admin GIS workspace for `navigation_nodes` and `navigation_edges` (Note: currently queries all nodes/edges globally; scope carefully if adding per-venue/exhibition filters). |
| `src/pages/admin/AdminBlocksPage.tsx` | Manages building/floor blocks stored as `navigation_nodes` (parsed via `extractBlocksFromNodes`). |

### Implementation Note on 3D Dependencies
- `maplibre-gl` and `three` (`@types/three`) are present in `package.json`, and `.maplibregl-canvas` CSS rules exist in `src/index.css`, **but 3D map rendering is not currently active**: `/map3d` redirects to `/map` in `src/App.tsx`, and all active maps render via **Leaflet** (`leaflet`). Always inspect before assuming MapLibre or Three.js is rendered.

---

## 3. Architecture and Implementation Rules

### Three-Layer Map Ownership
1. **Shared Venue Infrastructure**: `venues` + physical `navigation_nodes` (`venue_id` set, `exhibition_id` null, e.g., `path`, `entrance`, `emergency`, building blocks) and `navigation_edges`.
2. **Exhibition-Specific Content**: `stores` (linked via `exhibition_id`) and exhibition-specific `navigation_nodes` (`exhibition_id` set, e.g., `store` nodes).
3. **Visitor Exhibition Navigation**: `ExhibitionMapPage` passes `{ exhibitionId, exhibitionTitle, stores: allStores, nodes, edges }` via `scopedExhibition` to `MapPage`. When `scopedExhibition` is present, `MapPage` bypasses global `sessionStorage` (`NAV_RESOURCES_CACHE_KEY`) and global Supabase fetches so booths/nodes from other exhibitions never appear.

### Graph & Routing Integrity
- `navigation_nodes.type` is `'path' | 'entrance' | 'poi' | 'store' | 'emergency'`.
- `scopeNodesForExhibition` removes:
  - Any node with `n.exhibition_id && n.exhibition_id !== exhibition.id`.
  - Any `'store'` node whose `store_id` is not in `exhibitionStoreIds`.
  - Any node whose `venue_id` does not match `exhibition.venue_id` (when both are set).
  - Edges whose `from_node_id` or `to_node_id` is outside the retained node set.
- Preserve equirectangular `getDistance` in `src/utils/dijkstra.ts` for indoor/campus precision (`< 1 km`).

---

## 4. Step-by-Step Development Workflow

1. **Inspect graph & map code** (`MapPage.tsx`, `MapView.tsx`, `dijkstra.ts`, `visitorExhibitionService.ts`) before modifying routing or markers.
2. **Keep exhibition scoping intact**: Any new destination type or query parameter (`?to=`, `?toNode=`) must resolve against the scoped `stores`/`nodes` in `MapPage`.
3. **Protect shared venue nodes**: When editing exhibition booths or POIs, never overwrite or delete shared `venue_id` path/entrance nodes belonging to other exhibitions.
4. **Verify floor switching & KML**: Check `blocks.ts` and `kmlParser.ts` if changing how `floor` strings are formatted.

---

## 5. Common Mistakes and Prohibited Changes

- **Do not** replace the working Leaflet `MapView` / `MapPage` with a static image or placeholder.
- **Do not** let `MapPage` read global `sessionStorage` cache when `scopedExhibition` is provided.
- **Do not** assume `AdminBlocksPage` or `AdminNodesPage` already filter by `selectedExhibitionId`—inspect them first if modifying admin map scoping.
- **Do not** change `normalizeNavigationNodes` or `dijkstra.ts` distance math without running the full Dijkstra/geometry test suite.

---

## 6. Testing and Verification Requirements

- Run `npm test`—specifically verify `dijkstra.test.ts` (32 tests), `blocks.test.ts` (15 tests), `headingUp.test.ts` (14 tests), `kmlParser.test.ts` (12 tests), `geometry.test.ts` (10 tests), and `visitorExhibitionService.test.ts`.
- Run `npm run lint` and `npm run build`.
- Test `/exhibitions/:slug/map`, `?to=<storeId>`, `?toNode=<nodeId>`, and floor switching in the browser.

---

## 7. Definition of Done

- Shared venue paths/entrances work across exhibitions while booths, POIs, and destinations remain strictly isolated per exhibition.
- All routing, geometry, block, and scoping tests pass alongside `npm run lint` and `npm run build`.
