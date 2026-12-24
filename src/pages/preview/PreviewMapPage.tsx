import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Accessibility,
  ArrowUpDown,
  Clock,
  MapPin,
  Navigation,
  Search,
  Square,
  X,
} from 'lucide-react';
import { supabase, type FloorConnector, type IndoorFeature, type NavigationEdge, type NavigationNode, type Store, type VenueFloor } from '../../lib/supabase';
import { useVisitorExhibition } from '../../contexts/VisitorExhibitionContext';
import { MapView } from '../../components/MapView';
import { FloorSwitcherControl } from '../../components/map/FloorSwitcherControl';
import { BottomSheet, type BottomSheetSnap } from '../../components/ui';
import {
  fetchFloorConnectors,
  fetchIndoorFeatures,
  fetchVenueFloorsForExhibition,
} from '../../services/indoorMapService';
import {
  calculateShortestPathBetweenCoordinates,
  estimateRouteEta,
  generateTurnInstructions,
  getDistance,
} from '../../utils/dijkstra';
import { PreviewShell } from './PreviewShell';

interface PreviewMapContentProps {
  exhibitionId: string | null;
  stores: Store[];
  nodes: NavigationNode[];
  edges: NavigationEdge[];
}

function PreviewMapContent({ exhibitionId, stores, nodes, edges }: PreviewMapContentProps) {
  const [searchParams] = useSearchParams();
  const [sheetSnap, setSheetSnap] = useState<BottomSheetSnap>('peek');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(
    searchParams.get('to')
  );
  const [navigating, setNavigating] = useState(false);
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [indoorMode, setIndoorMode] = useState(true);

  const [venueFloors, setVenueFloors] = useState<VenueFloor[]>([]);
  const [activeFloor, setActiveFloor] = useState<VenueFloor | null>(null);
  const [indoorFeatures, setIndoorFeatures] = useState<IndoorFeature[]>([]);
  const [floorConnectors, setFloorConnectors] = useState<FloorConnector[]>([]);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeNodes, setRouteNodes] = useState<NavigationNode[]>([]);

  useEffect(() => {
    if (!exhibitionId) return;
    fetchVenueFloorsForExhibition(exhibitionId).then((floors) => {
      setVenueFloors(floors);
      setActiveFloor((prev) =>
        prev && floors.some((f) => f.id === prev.id) ? prev : floors[0] ?? null
      );
    });
    fetchFloorConnectors(null, exhibitionId).then(setFloorConnectors);
  }, [exhibitionId]);

  useEffect(() => {
    if (!activeFloor) {
      setIndoorFeatures([]);
      return;
    }
    fetchIndoorFeatures(activeFloor.id, exhibitionId).then(setIndoorFeatures);
  }, [activeFloor, exhibitionId]);

  const selectedStore = useMemo(
    () => stores.find((s) => s.id === selectedStoreId) ?? null,
    [stores, selectedStoreId]
  );

  // Sync deep-link ?to=<storeId>
  useEffect(() => {
    const to = searchParams.get('to');
    if (to) {
      setSelectedStoreId(to);
      setSheetSnap('half');
    }
  }, [searchParams]);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stores.slice(0, 24);
    return stores.filter((s) =>
      [s.name, s.categories?.name, s.floor].filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }, [stores, searchQuery]);

  const mapCenter = useMemo<[number, number]>(() => {
    if (activeFloor && activeFloor.origin_lat != null && activeFloor.origin_lng != null) {
      return [activeFloor.origin_lat, activeFloor.origin_lng];
    }
    const firstNode = nodes[0];
    if (firstNode) return [firstNode.latitude, firstNode.longitude];
    const firstStore = stores.find((s) => s.latitude != null && s.longitude != null);
    if (firstStore) return [firstStore.latitude!, firstStore.longitude!];
    return [6.535472, 80.401];
  }, [activeFloor, nodes, stores]);

  const startNavigation = () => {
    if (!selectedStore) return;
    setRouteError(null);

    const startNode = nodes.find((n) => n.type === 'entrance') ?? nodes[0];
    const destNode =
      (selectedStore.block_node_id && nodes.find((n) => n.id === selectedStore.block_node_id)) ||
      nodes.find((n) => n.store_id === selectedStore.id) ||
      null;

    const targetLat = destNode?.latitude ?? selectedStore.latitude;
    const targetLng = destNode?.longitude ?? selectedStore.longitude;

    if (!startNode || targetLat == null || targetLng == null) {
      setRouteError('No navigable coordinates are configured for this destination yet.');
      setRouteNodes([]);
      setNavigating(false);
      return;
    }

    const path = calculateShortestPathBetweenCoordinates(
      startNode.latitude,
      startNode.longitude,
      targetLat,
      targetLng,
      nodes,
      edges,
      startNode.id,
      destNode?.id ?? null,
      { accessibleOnly, connectors: floorConnectors }
    );

    if (path.length === 0) {
      setRouteError(
        accessibleOnly
          ? 'No accessible route connects to this destination. Try disabling Accessible mode.'
          : 'No walkable route connects to this destination yet.'
      );
      setRouteNodes([]);
      setNavigating(false);
      return;
    }

    setRouteNodes(path);
    setNavigating(true);
    setSheetSnap('half');
  };

  const stopNavigation = () => {
    setNavigating(false);
    setRouteNodes([]);
    setRouteError(null);
  };

  const routeDistanceMeters = useMemo(() => {
    let sum = 0;
    for (let i = 0; i < routeNodes.length - 1; i++) {
      sum += getDistance(
        routeNodes[i].latitude,
        routeNodes[i].longitude,
        routeNodes[i + 1].latitude,
        routeNodes[i + 1].longitude
      );
    }
    return sum;
  }, [routeNodes]);

  const turnInstructions = useMemo(
    () => (routeNodes.length > 0 ? generateTurnInstructions(routeNodes, edges) : []),
    [routeNodes, edges]
  );

  const eta = useMemo(
    () =>
      routeNodes.length > 0
        ? estimateRouteEta(routeNodes, routeDistanceMeters, { accessibleOnly })
        : null,
    [routeNodes, routeDistanceMeters, accessibleOnly]
  );

  const floorChangeStep = useMemo(
    () => turnInstructions.find((t) => t.direction === 'floor-change') ?? null,
    [turnInstructions]
  );

  return (
    <div className="exnav-mobile-map-frame relative h-full w-full overflow-hidden">
      {/* Real Leaflet Indoor/Outdoor Map */}
      <MapView
        latitude={mapCenter[0]}
        longitude={mapCenter[1]}
        stores={stores}
        nodes={nodes}
        edges={edges}
        route={routeNodes}
        theme="satellite"
        activeFloorPlan={activeFloor}
        indoorFeatures={indoorFeatures}
        highlightedStoreId={selectedStoreId}
        indoorMode={indoorMode}
        onSelectStore={(id) => {
          const matchedNode = nodes.find((n) => n.id === id);
          if (matchedNode?.store_id) {
            setSelectedStoreId(matchedNode.store_id);
          } else {
            setSelectedStoreId(id);
          }
          setSheetSnap('half');
        }}
      />

      {/* Right-Edge Compact Map Controls (Clear of bottom sheet & gestures) */}
      <div className="pointer-events-none absolute right-3 top-3 z-[1040] flex flex-col items-end gap-2">
        {venueFloors.length > 0 && (
          <button
            type="button"
            onClick={() => setIndoorMode((v) => !v)}
            className={[
              'pointer-events-auto h-10 cursor-pointer rounded-[8px] border px-3 text-[12px] font-bold shadow-sm transition-colors',
              indoorMode
                ? 'border-[#111111] bg-[#111111] text-white'
                : 'border-[#D6D3CB] bg-white text-[#111111]',
            ].join(' ')}
          >
            {indoorMode ? 'Indoor Plan' : 'Satellite'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setAccessibleOnly((v) => !v)}
          aria-pressed={accessibleOnly}
          aria-label="Toggle step-free accessible routing"
          className={[
            'pointer-events-auto inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[8px] border px-3 text-[12px] font-bold shadow-sm transition-colors',
            accessibleOnly
              ? 'border-[#0B7A71] bg-[#0F9D92] text-white'
              : 'border-[#D6D3CB] bg-white text-[#111111]',
          ].join(' ')}
        >
          <Accessibility size={15} />
          <span>{accessibleOnly ? 'Step-Free On' : 'Step-Free'}</span>
        </button>
      </div>

      {/* Floor Switcher (only shown when venue has calibrated floors) */}
      <FloorSwitcherControl
        floors={venueFloors}
        activeFloorId={activeFloor?.id ?? null}
        onSelectFloor={setActiveFloor}
      />

      {/* Draggable BottomSheet (Mobile) / Floating 360px Left Workspace (Desktop) */}
      <BottomSheet
        snap={sheetSnap}
        onSnapChange={setSheetSnap}
        ariaLabel="Indoor navigation panel"
        header={
          <div className="relative">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]"
            />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => {
                if (sheetSnap === 'peek') setSheetSnap('full');
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (sheetSnap === 'peek') setSheetSnap('full');
              }}
              placeholder="Search booths, exhibitors, or facilities"
              aria-label="Search map destinations"
              className="h-11 w-full rounded-[8px] border border-[#D6D3CB] bg-[#F4F3EE] pl-9 pr-9 text-[14px] text-[#111111]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-1 text-[#57534E]"
              >
                <X size={14} />
              </button>
            )}
          </div>
        }
      >
        {/* Multi-Floor Transition Notice */}
        {navigating && floorChangeStep && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-[8px] border border-[#0F9D92] bg-[#EBF7F6] px-3 py-2 text-[12px] font-semibold text-[#0B7A71]">
            <span className="inline-flex items-center gap-1.5">
              <ArrowUpDown size={14} />
              {floorChangeStep.text}
            </span>
          </div>
        )}

        {routeError && (
          <div
            role="alert"
            className="mb-3 rounded-[8px] border border-[#E11D48]/30 bg-[#FFF1F2] px-3 py-2 text-[12.5px] font-medium text-[#9F1239]"
          >
            {routeError}
          </div>
        )}

        {selectedStore ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="m-0 font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#0B7A71]">
                  {selectedStore.categories?.name || 'Destination'}
                </p>
                <h2 className="m-0 mt-0.5 text-[18px] font-extrabold text-[#111111]">
                  {selectedStore.name}
                </h2>
                {selectedStore.floor && (
                  <p className="m-0 mt-0.5 inline-flex items-center gap-1 text-[12.5px] text-[#57534E]">
                    <MapPin size={12} className="text-[#E9411B]" />
                    Floor {selectedStore.floor}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  stopNavigation();
                  setSelectedStoreId(null);
                }}
                aria-label="Clear selected destination"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[#D6D3CB] bg-white text-[#57534E]"
              >
                <X size={14} />
              </button>
            </div>

            {navigating && eta && (
              <div className="flex items-center gap-4 border-y border-[#E2DFD7] py-2.5 text-[13px]">
                <span className="font-extrabold text-[#111111]">
                  {eta.distanceMeters}m
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#0B7A71]">
                  <Clock size={13} />~{eta.estimatedMinutes} min est.
                </span>
              </div>
            )}

            <div className="flex gap-2">
              {!navigating ? (
                <button
                  type="button"
                  onClick={startNavigation}
                  className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#E9411B] px-4 text-[14px] font-bold text-white border-0 hover:bg-[#D13612] transition-colors"
                >
                  <Navigation size={15} />
                  <span>Start Navigation</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopNavigation}
                  className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#111111] px-4 text-[14px] font-bold text-white border-0"
                >
                  <Square size={13} />
                  <span>Stop Navigation</span>
                </button>
              )}
            </div>

            {navigating && turnInstructions.length > 0 && (
              <ol className="m-0 list-none divide-y divide-[#E2DFD7] border-t border-[#E2DFD7] p-0 pt-2">
                {turnInstructions.map((step, idx) => (
                  <li key={`${step.nodeId}-${idx}`} className="py-2 text-[13px] text-[#111111]">
                    <span className="mr-2 font-mono text-[11px] font-bold text-[#57534E]">
                      {idx + 1}.
                    </span>
                    {step.text}
                  </li>
                ))}
              </ol>
            )}
          </div>
        ) : (
          <div>
            <p className="m-0 mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#57534E]">
              {searchQuery ? `Results (${filteredStores.length})` : `${stores.length} Mapped Stops`}
            </p>
            <ul className="m-0 list-none divide-y divide-[#E2DFD7] p-0">
              {filteredStores.map((st) => (
                <li key={st.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStoreId(st.id);
                      setSheetSnap('half');
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-0 py-2.5 text-left hover:text-[#E9411B]"
                  >
                    <div className="min-w-0">
                      <p className="m-0 truncate text-[14px] font-bold text-[#111111]">
                        {st.name}
                      </p>
                      <p className="m-0 text-[12px] text-[#57534E]">
                        {st.categories?.name || 'Stop'}
                        {st.floor ? ` · Floor ${st.floor}` : ''}
                      </p>
                    </div>
                    <Navigation size={14} className="shrink-0 text-[#0F9D92]" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

/**
 * Exhibition-scoped indoor map inside /preview/exhibitions/:slug/map
 */
export function PreviewExhibitionMapPage() {
  const { exhibition, allStores, nodes, edges } = useVisitorExhibition();
  if (!exhibition) return null;
  return (
    <PreviewMapContent
      exhibitionId={exhibition.id}
      stores={allStores}
      nodes={nodes}
      edges={edges}
    />
  );
}

/**
 * Global indoor/outdoor map inside /preview/map
 */
export function PreviewGlobalMapPage() {
  const [stores, setStores] = useState<Store[]>([]);
  const [nodes, setNodes] = useState<NavigationNode[]>([]);
  const [edges, setEdges] = useState<NavigationEdge[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from('stores').select('*, categories:category_id(id, name, color)').eq('is_active', true),
      supabase.from('navigation_nodes').select('*'),
      supabase.from('navigation_edges').select('*'),
    ]).then(([sRes, nRes, eRes]) => {
      setStores((sRes.data || []) as Store[]);
      setNodes((nRes.data || []) as NavigationNode[]);
      setEdges((eRes.data || []) as NavigationEdge[]);
    });
  }, []);

  return (
    <PreviewShell mode="global" fullBleed>
      <PreviewMapContent
        exhibitionId={null}
        stores={stores}
        nodes={nodes}
        edges={edges}
      />
    </PreviewShell>
  );
}
