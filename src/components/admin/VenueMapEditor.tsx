import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MousePointer,
  Hand,
  MapPinPlus,
  GitBranch,
  Building2,
  QrCode,
  Upload,
  Undo2,
  Redo2,
  Save,
  Eye,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Layers,
  Satellite,
  Map as MapIcon,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
  Coffee,
  Store as StoreIcon,
  Navigation2,
  X,
  PenTool,
  Square,
  ArrowUpDown,
  Grid,
  Lock,
  Unlock,
  Copy,
  ShieldAlert,
  DoorOpen,
} from 'lucide-react';
import {
  supabase,
  type NavigationNode,
  type NavigationEdge,
  type Store,
  type NodeType,
  type VenueFloor,
  type IndoorFeature,
  type IndoorFeatureType,
} from '../../lib/supabase';
import { getDistance, calculateShortestPath, generateTurnInstructions } from '../../utils/dijkstra';
import { isFacilityStore } from '../../utils/facilities';
import { extractBlocksFromNodes } from '../../utils/blocks';
import { type QrCalibrateTarget } from '../../utils/qrCodeGenerator';
import { FloorPlanImportModal } from './editor/FloorPlanImportModal';
import { MapValidationPanel } from './editor/MapValidationPanel';
import { PublishWorkflowPanel } from './editor/PublishWorkflowPanel';
import { validateIndoorMap } from '../../engine/validation/mapValidator';
import { renderFloorPlanOverlay } from '../map/FloorPlanLayer';
import { floorToCalibration, renderVectorFeatures } from '../map/VectorGeometryLayer';
import { latLngToMeters } from '../../engine/coordinates/indoorTransform';
import {
  fetchVenueFloorsForExhibition,
  fetchIndoorFeatures,
  upsertIndoorFeature,
  deleteIndoorFeature,
} from '../../services/indoorMapService';

// ── Types ─────────────────────────────────────────────────────────────────────

export type EditorTool =
  | 'select'
  | 'pan'
  | 'add-node'
  | 'connect'
  | 'add-building'
  | 'add-qr'
  | 'add-emergency'
  | 'add-stairs'
  | 'add-elevator'
  | 'add-escalator'
  | 'draw-wall'
  | 'draw-corridor'
  | 'draw-room'
  | 'draw-booth'
  | 'draw-rect';

export type SelectedEntity =
  | { kind: 'node'; id: string }
  | { kind: 'edge'; id: string }
  | { kind: 'store'; id: string }
  | { kind: 'feature'; id: string }
  | null;

interface LayerVisibility {
  buildings: boolean;
  paths: boolean;
  nodes: boolean;
  exhibitors: boolean;
  facilities: boolean;
  qrAnchors: boolean;
}

interface EditorSnapshot {
  nodes: NavigationNode[];
  edges: NavigationEdge[];
  deletedNodeIds: string[];
  deletedEdgeIds: string[];
}

interface VenueMapEditorProps {
  persistedNodes: NavigationNode[];
  persistedEdges: NavigationEdge[];
  stores: Store[];
  exhibitionId?: string | null;
  venueId?: string | null;
  onSaved: () => void;
  onOpenKmlImport: () => void;
  onOpenQrCode: (target: QrCalibrateTarget) => void;
}

const TILE_LAYERS = {
  satellite: {
    url: 'https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    subdomains: ['0', '1', '2', '3'],
  },
  street: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: ['a', 'b', 'c'],
  },
};

const NODE_COLORS: Record<NodeType, string> = {
  path: '#475569',
  entrance: '#0D9488',
  poi: '#2563EB',
  store: '#7C3AED',
  emergency: '#E11D48',
  stairs: '#D97706',
  elevator: '#0284C7',
  escalator: '#0891B2',
  qr_anchor: '#E83E18',
};

export function VenueMapEditor({
  persistedNodes,
  persistedEdges,
  stores,
  exhibitionId = null,
  venueId = null,
  onSaved,
  onOpenKmlImport,
  onOpenQrCode,
}: VenueMapEditorProps) {
  // ── Editing State (separate from persisted state) ───────────────────────────
  const [draftNodes, setDraftNodes] = useState<NavigationNode[]>(persistedNodes);
  const [draftEdges, setDraftEdges] = useState<NavigationEdge[]>(persistedEdges);
  const [deletedNodeIds, setDeletedNodeIds] = useState<Set<string>>(new Set());
  const [deletedEdgeIds, setDeletedEdgeIds] = useState<Set<string>>(new Set());
  const [isFloorImportOpen, setIsFloorImportOpen] = useState(false);
  const [venueFloors, setVenueFloors] = useState<VenueFloor[]>([]);
  const [activeFloorPlan, setActiveFloorPlan] = useState<VenueFloor | null>(null);
  const [indoorFeatures, setIndoorFeatures] = useState<IndoorFeature[]>([]);
  const [drawingPoints, setDrawingPoints] = useState<Array<{ lat: number; lng: number }>>([]);
  const [testStartId, setTestStartId] = useState('');
  const [testEndId, setTestEndId] = useState('');
  const [testAccessible, setTestAccessible] = useState(false);
  const [testRouteResult, setTestRouteResult] = useState<{
    status: 'ok' | 'none';
    steps: string[];
  } | null>(null);
  const floorPlanLayerRef = useRef<L.LayerGroup | null>(null);
  const vectorLayerRef = useRef<L.LayerGroup | null>(null);
  const drawPreviewLayerRef = useRef<L.LayerGroup | null>(null);
  const testRouteLayerRef = useRef<L.LayerGroup | null>(null);

  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedEntity>(null);

  const [tileMode, setTileMode] = useState<'satellite' | 'street'>('satellite');
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [layers, setLayers] = useState<LayerVisibility>({
    buildings: true,
    paths: true,
    nodes: true,
    exhibitors: true,
    facilities: true,
    qrAnchors: true,
  });

  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [rightTab, setRightTab] = useState<'inspector' | 'validate' | 'publish'>('inspector');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [lockedFeatureIds, setLockedFeatureIds] = useState<Set<string>>(new Set());
  const [copiedFeature, setCopiedFeature] = useState<IndoorFeature | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Map refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const drawGroupRef = useRef<L.FeatureGroup | null>(null);

  // Sync persisted changes when clean
  const isDirty = useMemo(() => {
    if (deletedNodeIds.size > 0 || deletedEdgeIds.size > 0) return true;
    if (draftNodes.length !== persistedNodes.length || draftEdges.length !== persistedEdges.length) return true;
    const pNodeMap = new Map(persistedNodes.map((n) => [n.id, n]));
    for (const n of draftNodes) {
      const p = pNodeMap.get(n.id);
      if (!p) return true;
      if (
        p.label !== n.label ||
        p.type !== n.type ||
        p.floor !== n.floor ||
        Math.abs(p.latitude - n.latitude) > 1e-7 ||
        Math.abs(p.longitude - n.longitude) > 1e-7
      ) {
        return true;
      }
    }
    const pEdgeMap = new Map(persistedEdges.map((e) => [e.id, e]));
    for (const e of draftEdges) {
      const p = pEdgeMap.get(e.id);
      if (!p) return true;
      if (
        p.is_bidirectional !== e.is_bidirectional ||
        Math.abs(p.distance - e.distance) > 0.01
      ) {
        return true;
      }
    }
    return false;
  }, [draftNodes, draftEdges, persistedNodes, persistedEdges, deletedNodeIds, deletedEdgeIds]);

  useEffect(() => {
    if (!isDirty) {
      setDraftNodes(persistedNodes);
      setDraftEdges(persistedEdges);
    }
  }, [persistedNodes, persistedEdges, isDirty]);

  // Unsaved changes browser warning
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // ── Undo / Redo Helpers ─────────────────────────────────────────────────────
  const pushUndo = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-24),
      {
        nodes: draftNodes.map((n) => ({ ...n })),
        edges: draftEdges.map((e) => ({ ...e })),
        deletedNodeIds: Array.from(deletedNodeIds),
        deletedEdgeIds: Array.from(deletedEdgeIds),
      },
    ]);
    setRedoStack([]);
  }, [draftNodes, draftEdges, deletedNodeIds, deletedEdgeIds]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [
        ...r,
        {
          nodes: draftNodes,
          edges: draftEdges,
          deletedNodeIds: Array.from(deletedNodeIds),
          deletedEdgeIds: Array.from(deletedEdgeIds),
        },
      ]);
      setDraftNodes(last.nodes);
      setDraftEdges(last.edges);
      setDeletedNodeIds(new Set(last.deletedNodeIds));
      setDeletedEdgeIds(new Set(last.deletedEdgeIds));
      return prev.slice(0, -1);
    });
  }, [draftNodes, draftEdges, deletedNodeIds, deletedEdgeIds]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [
        ...u,
        {
          nodes: draftNodes,
          edges: draftEdges,
          deletedNodeIds: Array.from(deletedNodeIds),
          deletedEdgeIds: Array.from(deletedEdgeIds),
        },
      ]);
      setDraftNodes(next.nodes);
      setDraftEdges(next.edges);
      setDeletedNodeIds(new Set(next.deletedNodeIds));
      setDeletedEdgeIds(new Set(next.deletedEdgeIds));
      return prev.slice(0, -1);
    });
  }, [draftNodes, draftEdges, deletedNodeIds, deletedEdgeIds]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      switch (e.key.toLowerCase()) {
        case 'v': setActiveTool('select'); setConnectSourceId(null); break;
        case 'h': setActiveTool('pan'); setConnectSourceId(null); break;
        case 'n': setActiveTool('add-node'); setConnectSourceId(null); break;
        case 'c': setActiveTool('connect'); setConnectSourceId(null); break;
        case 'b': setActiveTool('add-building'); setConnectSourceId(null); break;
        case 'q': setActiveTool('add-qr'); setConnectSourceId(null); break;
        case 'escape': setConnectSourceId(null); setSelected(null); break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // ── Derived Data ────────────────────────────────────────────────────────────
  const buildings = useMemo(() => extractBlocksFromNodes(draftNodes), [draftNodes]);
  const exhibitors = useMemo(() => stores.filter((s) => !isFacilityStore(s)), [stores]);
  const facilities = useMemo(() => stores.filter((s) => isFacilityStore(s)), [stores]);
  const availableFloors = useMemo(() => {
    const set = new Set<string>();
    draftNodes.forEach((n) => { if (n.floor) set.add(n.floor); });
    return Array.from(set).sort();
  }, [draftNodes]);

  const visibleNodes = useMemo(
    () =>
      draftNodes.filter((n) => {
        if (floorFilter !== 'all' && (n.floor || '1') !== floorFilter) return false;
        if (n.type === 'entrance' && !layers.qrAnchors && !layers.nodes) return false;
        if (n.type === 'path' && !layers.nodes) return false;
        return true;
      }),
    [draftNodes, floorFilter, layers]
  );

  const orphanCount = useMemo(() => {
    const connected = new Set<string>();
    draftEdges.forEach((e) => {
      connected.add(e.from_node_id);
      connected.add(e.to_node_id);
    });
    return draftNodes.filter((n) => !connected.has(n.id)).length;
  }, [draftNodes, draftEdges]);

  // ── Refs for Leaflet callbacks ──────────────────────────────────────────────
  const toolRef = useRef(activeTool);
  const connectSourceRef = useRef(connectSourceId);
  const draftNodesRef = useRef(draftNodes);
  useEffect(() => { toolRef.current = activeTool; }, [activeTool]);
  useEffect(() => { connectSourceRef.current = connectSourceId; }, [connectSourceId]);
  useEffect(() => { draftNodesRef.current = draftNodes; }, [draftNodes]);

  // ── Initialize Leaflet Map ──────────────────────────────────────────────────
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const firstNode = persistedNodes[0];
    const center: [number, number] = firstNode
      ? [firstNode.latitude, firstNode.longitude]
      : [6.535472, 80.401000];

    const map = L.map(mapContainerRef.current, {
      center,
      zoom: 18,
      zoomControl: false,
      attributionControl: false,
    });

    const tile = L.tileLayer(TILE_LAYERS.satellite.url, {
      maxZoom: 20,
      subdomains: TILE_LAYERS.satellite.subdomains,
    }).addTo(map);

    const floorGroup = L.layerGroup().addTo(map);
    const vectorGroup = L.layerGroup().addTo(map);
    const drawPreviewGroup = L.layerGroup().addTo(map);
    const testRouteGroup = L.layerGroup().addTo(map);
    const drawGroup = L.featureGroup().addTo(map);
    mapRef.current = map;
    tileLayerRef.current = tile;
    floorPlanLayerRef.current = floorGroup;
    vectorLayerRef.current = vectorGroup;
    drawPreviewLayerRef.current = drawPreviewGroup;
    testRouteLayerRef.current = testRouteGroup;
    drawGroupRef.current = drawGroup;

    if (persistedNodes.length > 1) {
      const bounds = persistedNodes.map((n) => [n.latitude, n.longitude] as L.LatLngTuple);
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 19 });
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const tool = toolRef.current;
      if (
        tool === 'draw-wall' ||
        tool === 'draw-corridor' ||
        tool === 'draw-room' ||
        tool === 'draw-booth' ||
        tool === 'draw-rect'
      ) {
        setDrawingPoints((prev) => [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }]);
        return;
      }
      if (
        tool === 'add-node' ||
        tool === 'add-building' ||
        tool === 'add-qr' ||
        tool === 'add-emergency' ||
        tool === 'add-stairs' ||
        tool === 'add-elevator' ||
        tool === 'add-escalator'
      ) {
        const lat = Math.round(e.latlng.lat * 1_000_000) / 1_000_000;
        const lng = Math.round(e.latlng.lng * 1_000_000) / 1_000_000;
        const tempId = `temp-node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const nodeType: NodeType =
          tool === 'add-qr'
            ? 'entrance'
            : tool === 'add-building'
            ? 'poi'
            : tool === 'add-emergency'
            ? 'emergency'
            : tool === 'add-stairs'
            ? 'stairs'
            : tool === 'add-elevator'
            ? 'elevator'
            : tool === 'add-escalator'
            ? 'escalator'
            : 'path';
        const defaultLabel =
          tool === 'add-qr'
            ? `QR Anchor ${draftNodesRef.current.filter((n) => n.type === 'entrance').length + 1}`
            : tool === 'add-building'
            ? `Building ${draftNodesRef.current.filter((n) => n.type === 'poi').length + 1}`
            : tool === 'add-emergency'
            ? `Emergency Exit ${draftNodesRef.current.filter((n) => n.type === 'emergency').length + 1}`
            : tool === 'add-stairs'
            ? `Stairs ${draftNodesRef.current.filter((n) => n.type === 'stairs').length + 1}`
            : tool === 'add-elevator'
            ? `Elevator ${draftNodesRef.current.filter((n) => n.type === 'elevator').length + 1}`
            : tool === 'add-escalator'
            ? `Escalator ${draftNodesRef.current.filter((n) => n.type === 'escalator').length + 1}`
            : `Node ${draftNodesRef.current.length + 1}`;

        const newNode: NavigationNode = {
          id: tempId,
          label: defaultLabel,
          latitude: lat,
          longitude: lng,
          floor: '1',
          type: nodeType,
          store_id: null,
          created_at: new Date().toISOString(),
        };

        setDraftNodes((prev) => [...prev, newNode]);
        setSelected({ kind: 'node', id: tempId });
        setShowRightPanel(true);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      floorPlanLayerRef.current = null;
      vectorLayerRef.current = null;
      drawPreviewLayerRef.current = null;
      testRouteLayerRef.current = null;
      drawGroupRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load calibrated venue floors for this exhibition/venue
  useEffect(() => {
    if (!exhibitionId && !venueId) return;
    fetchVenueFloorsForExhibition(exhibitionId, venueId).then((floors) => {
      setVenueFloors(floors);
      if (floors.length > 0) {
        setActiveFloorPlan((prev) => prev ?? floors[0]);
      }
    });
  }, [exhibitionId, venueId]);

  // Render active calibrated floor-plan overlay & load its vector features
  useEffect(() => {
    if (floorPlanLayerRef.current) {
      renderFloorPlanOverlay(floorPlanLayerRef.current, activeFloorPlan, 0.8);
    }
    if (!activeFloorPlan || activeFloorPlan.id.startsWith('local-floor-')) {
      setIndoorFeatures([]);
      return;
    }
    fetchIndoorFeatures(activeFloorPlan.id, exhibitionId).then(setIndoorFeatures);
  }, [activeFloorPlan, exhibitionId]);

  // Render saved vector features on map with click-to-inspect
  useEffect(() => {
    if (!vectorLayerRef.current) return;
    const fallback: [number, number] = persistedNodes[0]
      ? [persistedNodes[0].latitude, persistedNodes[0].longitude]
      : [6.535472, 80.401];
    const cal = floorToCalibration(activeFloorPlan, fallback);
    renderVectorFeatures(vectorLayerRef.current, indoorFeatures, cal, {
      selectedFeatureId: selected?.kind === 'feature' ? selected.id : null,
      onSelectFeature: (feat) => {
        setSelected({ kind: 'feature', id: feat.id });
        setRightTab('inspector');
        setShowRightPanel(true);
      },
    });
  }, [indoorFeatures, activeFloorPlan, persistedNodes, selected]);

  // Render in-progress drawing polyline/polygon preview
  useEffect(() => {
    const group = drawPreviewLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (drawingPoints.length === 0) return;
    const latLngs = drawingPoints.map((p) => [p.lat, p.lng] as L.LatLngTuple);
    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#E83E18',
        weight: 3,
        dashArray: '6 4',
      }).addTo(group);
    }
    latLngs.forEach((pt) => {
      L.circleMarker(pt, {
        radius: 5,
        color: '#fff',
        weight: 2,
        fillColor: '#E83E18',
        fillOpacity: 1,
      }).addTo(group);
    });
  }, [drawingPoints]);

  // Switch tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tileLayerRef.current) return;
    map.removeLayer(tileLayerRef.current);
    const cfg = TILE_LAYERS[tileMode];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      maxZoom: 20,
      subdomains: cfg.subdomains,
    }).addTo(map);
  }, [tileMode]);

  // ── Render Map Layers ───────────────────────────────────────────────────────
  useEffect(() => {
    const group = drawGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();
    const nodeMap = new Map(draftNodes.map((n) => [n.id, n]));

    // 1. Navigation Paths (Edges)
    if (layers.paths) {
      draftEdges.forEach((edge) => {
        const from = nodeMap.get(edge.from_node_id);
        const to = nodeMap.get(edge.to_node_id);
        if (!from || !to) return;
        if (floorFilter !== 'all' && (from.floor || '1') !== floorFilter && (to.floor || '1') !== floorFilter) {
          return;
        }
        const isSel = selected?.kind === 'edge' && selected.id === edge.id;
        const line = L.polyline(
          [
            [from.latitude, from.longitude],
            [to.latitude, to.longitude],
          ],
          {
            color: isSel ? '#1D4ED8' : edge.is_bidirectional ? '#2563EB' : '#F59E0B',
            weight: isSel ? 5 : 3,
            opacity: isSel ? 1 : 0.8,
            dashArray: edge.is_bidirectional ? undefined : '6 5',
          }
        );
        line.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          setSelected({ kind: 'edge', id: edge.id });
          setShowRightPanel(true);
        });
        line.addTo(group);
      });
    }

    // 2. Navigation Nodes & QR Anchors
    visibleNodes.forEach((node) => {
      const isSel = selected?.kind === 'node' && selected.id === node.id;
      const isConnSrc = connectSourceId === node.id;
      const color = NODE_COLORS[node.type] || '#475569';

      const marker = L.circleMarker([node.latitude, node.longitude], {
        radius: isSel || isConnSrc ? 9 : node.type === 'path' ? 5 : 7,
        color: isSel ? '#0F172A' : isConnSrc ? '#14B8A6' : '#FFFFFF',
        weight: isSel || isConnSrc ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(`${node.label} (${node.type})`, { direction: 'top', offset: [0, -6] });

      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (toolRef.current === 'connect') {
          const srcId = connectSourceRef.current;
          if (!srcId) {
            setConnectSourceId(node.id);
          } else if (srcId !== node.id) {
            const srcNode = nodeMap.get(srcId);
            if (srcNode) {
              const dist = Math.max(1, Math.round(getDistance(srcNode.latitude, srcNode.longitude, node.latitude, node.longitude) * 10) / 10);
              const exists = draftEdges.some(
                (e) =>
                  (e.from_node_id === srcId && e.to_node_id === node.id) ||
                  (e.from_node_id === node.id && e.to_node_id === srcId)
              );
              if (!exists) {
                pushUndo();
                const edgeId = `temp-edge-${Date.now()}`;
                setDraftEdges((prev) => [
                  ...prev,
                  {
                    id: edgeId,
                    from_node_id: srcId,
                    to_node_id: node.id,
                    distance: dist,
                    is_bidirectional: true,
                    created_at: new Date().toISOString(),
                  },
                ]);
                setSelected({ kind: 'edge', id: edgeId });
              }
            }
            setConnectSourceId(null);
          }
          return;
        }
        setSelected({ kind: 'node', id: node.id });
        setShowRightPanel(true);
      });

      marker.addTo(group);
    });

    // 3. Exhibitors & Facilities
    stores.forEach((st) => {
      if (!st.latitude || !st.longitude) return;
      const isFac = isFacilityStore(st);
      if (isFac && !layers.facilities) return;
      if (!isFac && !layers.exhibitors) return;
      if (floorFilter !== 'all' && (st.floor || '1') !== floorFilter) return;

      const isSel = selected?.kind === 'store' && selected.id === st.id;
      const marker = L.circleMarker([st.latitude, st.longitude], {
        radius: isSel ? 9 : 6,
        color: isSel ? '#0F172A' : '#FFFFFF',
        weight: isSel ? 3 : 2,
        fillColor: isFac ? '#EA580C' : '#7C3AED',
        fillOpacity: 0.9,
      });
      marker.bindTooltip(`${st.name} (${isFac ? 'Facility' : 'Exhibitor'})`, { direction: 'top' });
      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setSelected({ kind: 'store', id: st.id });
        setShowRightPanel(true);
      });
      marker.addTo(group);
    });
  }, [draftNodes, draftEdges, visibleNodes, stores, layers, floorFilter, selected, connectSourceId, pushUndo]);

  // ── Inspector Mutations ─────────────────────────────────────────────────────
  const selectedNode = selected?.kind === 'node' ? draftNodes.find((n) => n.id === selected.id) ?? null : null;
  const selectedEdge = selected?.kind === 'edge' ? draftEdges.find((e) => e.id === selected.id) ?? null : null;
  const selectedStore = selected?.kind === 'store' ? stores.find((s) => s.id === selected.id) ?? null : null;
  const selectedFeature = selected?.kind === 'feature' ? indoorFeatures.find((f) => f.id === selected.id) ?? null : null;

  const validationReport = useMemo(
    () =>
      validateIndoorMap({
        floors: venueFloors,
        features: indoorFeatures,
        nodes: draftNodes,
        edges: draftEdges,
        stores,
      }),
    [venueFloors, indoorFeatures, draftNodes, draftEdges, stores]
  );

  const duplicateSelectedFeature = async () => {
    const src = selectedFeature ?? copiedFeature;
    if (!src) return;
    const offsetPts = src.geometry_meters.points.map((p) => ({ x: p.x + 2, y: p.y + 2 }));
    const dup: Omit<IndoorFeature, 'id' | 'created_at' | 'updated_at'> = {
      floor_id: src.floor_id,
      exhibition_id: src.exhibition_id,
      feature_type: src.feature_type,
      label: `${src.label || src.feature_type} Copy`,
      geometry_meters: { ...src.geometry_meters, points: offsetPts },
      style: src.style,
      store_id: null,
    };
    if (activeFloorPlan && !activeFloorPlan.id.startsWith('local-floor-')) {
      const saved = await upsertIndoorFeature(dup);
      setIndoorFeatures((prev) => [...prev, saved]);
      setSelected({ kind: 'feature', id: saved.id });
    } else {
      const id = `local-feat-${Date.now()}`;
      setIndoorFeatures((prev) => [
        ...prev,
        { ...dup, id, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      ]);
      setSelected({ kind: 'feature', id });
    }
    setCopiedFeature(src);
  };

  const updateSelectedNode = (patch: Partial<NavigationNode>) => {
    if (!selectedNode) return;
    pushUndo();
    setDraftNodes((prev) => prev.map((n) => (n.id === selectedNode.id ? { ...n, ...patch } : n)));
  };

  const deleteSelectedNode = () => {
    if (!selectedNode) return;
    if (!window.confirm(`Delete node "${selectedNode.label}" and its connected paths?`)) return;
    pushUndo();
    if (!selectedNode.id.startsWith('temp-node-')) {
      setDeletedNodeIds((prev) => new Set(prev).add(selectedNode.id));
    }
    draftEdges.forEach((e) => {
      if ((e.from_node_id === selectedNode.id || e.to_node_id === selectedNode.id) && !e.id.startsWith('temp-edge-')) {
        setDeletedEdgeIds((prev) => new Set(prev).add(e.id));
      }
    });
    setDraftNodes((prev) => prev.filter((n) => n.id !== selectedNode.id));
    setDraftEdges((prev) => prev.filter((e) => e.from_node_id !== selectedNode.id && e.to_node_id !== selectedNode.id));
    setSelected(null);
  };

  const updateSelectedEdge = (patch: Partial<NavigationEdge>) => {
    if (!selectedEdge) return;
    pushUndo();
    setDraftEdges((prev) => prev.map((e) => (e.id === selectedEdge.id ? { ...e, ...patch } : e)));
  };

  const deleteSelectedEdge = () => {
    if (!selectedEdge) return;
    if (!window.confirm('Delete this path connection?')) return;
    pushUndo();
    if (!selectedEdge.id.startsWith('temp-edge-')) {
      setDeletedEdgeIds((prev) => new Set(prev).add(selectedEdge.id));
    }
    setDraftEdges((prev) => prev.filter((e) => e.id !== selectedEdge.id));
    setSelected(null);
  };

  // ── Save & Validation ───────────────────────────────────────────────────────
  const handleSaveChanges = async () => {
    // Validate
    for (const n of draftNodes) {
      if (!n.label.trim()) {
        setSaveMessage({ type: 'err', text: 'Every node must have a non-empty name.' });
        return;
      }
      if (isNaN(n.latitude) || isNaN(n.longitude)) {
        setSaveMessage({ type: 'err', text: `Invalid coordinates on node "${n.label}".` });
        return;
      }
    }

    setSaving(true);
    setSaveMessage(null);
    try {
      // 1. Delete removed edges & nodes
      if (deletedEdgeIds.size > 0) {
        const { error } = await supabase.from('navigation_edges').delete().in('id', Array.from(deletedEdgeIds));
        if (error) throw error;
      }
      if (deletedNodeIds.size > 0) {
        const { error } = await supabase.from('navigation_nodes').delete().in('id', Array.from(deletedNodeIds));
        if (error) throw error;
      }

      // 2. Insert new nodes and map temp IDs -> real UUIDs
      const idMap = new Map<string, string>();
      const newNodes = draftNodes.filter((n) => n.id.startsWith('temp-node-'));
      if (newNodes.length > 0) {
        const { data: inserted, error } = await supabase
          .from('navigation_nodes')
          .insert(
            newNodes.map((n) => ({
              label: n.label.trim(),
              latitude: n.latitude,
              longitude: n.longitude,
              floor: n.floor || '1',
              type: n.type,
              store_id: n.store_id || null,
            }))
          )
          .select();
        if (error) throw error;
        inserted?.forEach((row, idx) => {
          idMap.set(newNodes[idx].id, row.id);
        });
      }

      // 3. Update modified existing nodes
      const pNodeMap = new Map(persistedNodes.map((n) => [n.id, n]));
      for (const n of draftNodes) {
        if (n.id.startsWith('temp-node-')) continue;
        const p = pNodeMap.get(n.id);
        if (
          p &&
          (p.label !== n.label ||
            p.type !== n.type ||
            p.floor !== n.floor ||
            Math.abs(p.latitude - n.latitude) > 1e-7 ||
            Math.abs(p.longitude - n.longitude) > 1e-7)
        ) {
          const { error } = await supabase
            .from('navigation_nodes')
            .update({
              label: n.label.trim(),
              type: n.type,
              floor: n.floor || '1',
              latitude: n.latitude,
              longitude: n.longitude,
            })
            .eq('id', n.id);
          if (error) throw error;
        }
      }

      // 4. Insert new edges
      const newEdges = draftEdges.filter((e) => e.id.startsWith('temp-edge-'));
      if (newEdges.length > 0) {
        const { error } = await supabase.from('navigation_edges').insert(
          newEdges.map((e) => ({
            from_node_id: idMap.get(e.from_node_id) ?? e.from_node_id,
            to_node_id: idMap.get(e.to_node_id) ?? e.to_node_id,
            distance: e.distance,
            is_bidirectional: e.is_bidirectional,
          }))
        );
        if (error) throw error;
      }

      // 5. Update modified existing edges
      const pEdgeMap = new Map(persistedEdges.map((e) => [e.id, e]));
      for (const e of draftEdges) {
        if (e.id.startsWith('temp-edge-')) continue;
        const p = pEdgeMap.get(e.id);
        if (p && (p.is_bidirectional !== e.is_bidirectional || Math.abs(p.distance - e.distance) > 0.01)) {
          const { error } = await supabase
            .from('navigation_edges')
            .update({ distance: e.distance, is_bidirectional: e.is_bidirectional })
            .eq('id', e.id);
          if (error) throw error;
        }
      }

      setDeletedNodeIds(new Set());
      setDeletedEdgeIds(new Set());
      setUndoStack([]);
      setRedoStack([]);
      setSaveMessage({ type: 'ok', text: 'All venue map changes saved.' });
      onSaved();
    } catch (err) {
      setSaveMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save changes.' });
    } finally {
      setSaving(false);
    }
  };

  const focusCoords = (lat: number, lng: number) => {
    mapRef.current?.setView([lat, lng], 19, { animate: true });
  };

  const fitVenue = () => {
    if (!mapRef.current || draftNodes.length === 0) return;
    mapRef.current.fitBounds(
      draftNodes.map((n) => [n.latitude, n.longitude] as L.LatLngTuple),
      { padding: [40, 40], maxZoom: 19 }
    );
  };

  const toolButtons: Array<{ id: EditorTool; label: string; shortcut: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Select', shortcut: 'V', icon: <MousePointer size={14} /> },
    { id: 'pan', label: 'Pan', shortcut: 'H', icon: <Hand size={14} /> },
    { id: 'add-node', label: 'Add Node', shortcut: 'N', icon: <MapPinPlus size={14} /> },
    { id: 'connect', label: 'Connect', shortcut: 'C', icon: <GitBranch size={14} /> },
    { id: 'add-building', label: 'Building', shortcut: 'B', icon: <Building2 size={14} /> },
    { id: 'add-qr', label: 'Add QR', shortcut: 'Q', icon: <QrCode size={14} /> },
    { id: 'add-emergency', label: 'Exit / SOS', shortcut: '', icon: <DoorOpen size={14} /> },
    { id: 'add-stairs', label: 'Stairs', shortcut: '', icon: <ArrowUpDown size={14} /> },
    { id: 'add-elevator', label: 'Elevator', shortcut: '', icon: <ArrowUpDown size={14} /> },
    { id: 'draw-wall', label: 'Wall', shortcut: '', icon: <PenTool size={14} /> },
    { id: 'draw-corridor', label: 'Corridor', shortcut: '', icon: <PenTool size={14} /> },
    { id: 'draw-room', label: 'Room', shortcut: '', icon: <Square size={14} /> },
    { id: 'draw-booth', label: 'Booth', shortcut: '', icon: <Square size={14} /> },
    { id: 'draw-rect', label: 'Rect Booth', shortcut: '', icon: <Square size={14} /> },
  ];

  const isDrawingVectorTool =
    activeTool === 'draw-wall' ||
    activeTool === 'draw-corridor' ||
    activeTool === 'draw-room' ||
    activeTool === 'draw-booth' ||
    activeTool === 'draw-rect';

  const handleFinishVectorShape = async () => {
    if (drawingPoints.length < 2) return;
    const fallback: [number, number] = persistedNodes[0]
      ? [persistedNodes[0].latitude, persistedNodes[0].longitude]
      : [6.535472, 80.401];
    const cal = floorToCalibration(activeFloorPlan, fallback);
    const snapVal = (v: number) => (snapToGrid ? Math.round(v * 2) / 2 : v);

    let metricPoints = drawingPoints.map((pt) => {
      const m = latLngToMeters(pt, cal);
      return { x: snapVal(m.x), y: snapVal(m.y) };
    });

    // If draw-rect, build a clean 4-corner rectangle from the first 2 points
    if (activeTool === 'draw-rect' && metricPoints.length >= 2) {
      const p1 = metricPoints[0];
      const p2 = metricPoints[metricPoints.length - 1];
      metricPoints = [
        { x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y) },
        { x: Math.max(p1.x, p2.x), y: Math.min(p1.y, p2.y) },
        { x: Math.max(p1.x, p2.x), y: Math.max(p1.y, p2.y) },
        { x: Math.min(p1.x, p2.x), y: Math.max(p1.y, p2.y) },
      ];
    }

    const featureType: IndoorFeatureType =
      activeTool === 'draw-wall'
        ? 'wall'
        : activeTool === 'draw-corridor'
        ? 'corridor'
        : activeTool === 'draw-room'
        ? 'room'
        : 'booth';

    const labelPrefix =
      featureType === 'wall'
        ? 'Wall'
        : featureType === 'corridor'
        ? 'Corridor'
        : featureType === 'room'
        ? 'Room'
        : 'Booth';

    const newFeat: Omit<IndoorFeature, 'id' | 'created_at' | 'updated_at'> = {
      floor_id: activeFloorPlan?.id ?? 'local-floor',
      exhibition_id: exhibitionId,
      feature_type: featureType,
      label: `${labelPrefix} ${indoorFeatures.filter((f) => f.feature_type === featureType).length + 1}`,
      geometry_meters: {
        type: featureType === 'wall' ? 'polyline' : 'polygon',
        points: metricPoints,
      },
      style: null,
      store_id: null,
    };

    try {
      if (activeFloorPlan && !activeFloorPlan.id.startsWith('local-floor-')) {
        const saved = await upsertIndoorFeature(newFeat);
        setIndoorFeatures((prev) => [...prev, saved]);
      } else {
        setIndoorFeatures((prev) => [
          ...prev,
          {
            ...newFeat,
            id: `local-feat-${Date.now()}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]);
      }
      setSaveMessage({ type: 'ok', text: `${labelPrefix} geometry added.` });
    } catch (err) {
      setSaveMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save geometry.',
      });
    } finally {
      setDrawingPoints([]);
      setActiveTool('select');
    }
  };

  return (
    <section className="admin-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Contextual GIS Toolbar */}
      <div
        style={{
          padding: '0.6rem 0.9rem',
          borderBottom: '1px solid var(--admin-border)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          background: 'var(--admin-surface)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => setShowLeftPanel((v) => !v)}
            title="Toggle Layers Panel"
          >
            <Layers size={15} />
          </button>

          <div style={{ width: 1, height: 22, background: 'var(--admin-border)', margin: '0 0.2rem' }} />

          {toolButtons.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTool(t.id);
                setConnectSourceId(null);
              }}
              className={activeTool === t.id ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              title={`${t.label} (${t.shortcut})`}
            >
              {t.icon}
              <span className="hidden md:inline">{t.label}</span>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          {isDirty && (
            <span className="admin-badge admin-badge-amber">Unsaved changes</span>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Y)"
          >
            <Redo2 size={14} />
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsFloorImportOpen(true)} title="Import & Calibrate Floor Plan">
            <Layers size={14} /> <span className="hidden sm:inline">Floor Plan</span>
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenKmlImport} title="Import KML">
            <Upload size={14} /> <span className="hidden sm:inline">KML</span>
          </button>
          <a href="/map" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm" title="Preview Visitor Map">
            <Eye size={14} /> <span className="hidden sm:inline">Preview</span>
          </a>
          <button
            type="button"
            className={`btn btn-sm ${snapToGrid ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSnapToGrid((v) => !v)}
            title="Snap drawn geometry to 0.5m grid"
          >
            <Grid size={14} /> <span className="hidden sm:inline">Grid</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setRightTab('validate');
              setShowRightPanel(true);
            }}
            title="Inspect map validation errors & warnings"
          >
            <ShieldAlert size={14} color={validationReport.errors.length > 0 ? '#E11D48' : undefined} />
            <span className="hidden sm:inline">
              Validate ({validationReport.errors.length})
            </span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSaveChanges}
            disabled={!isDirty || saving}
          >
            <Save size={14} />
            {saving ? 'Saving...' : 'Save'}
          </button>
          {isDrawingVectorTool && drawingPoints.length >= 2 && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: '#E83E18', color: '#fff' }}
              onClick={handleFinishVectorShape}
            >
              Finish Shape ({drawingPoints.length})
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-icon"
            onClick={() => setShowRightPanel((v) => !v)}
            title="Toggle Inspector Panel"
          >
            <SlidersHorizontal size={15} />
          </button>
        </div>
      </div>

      {saveMessage && (
        <div
          style={{
            padding: '0.5rem 1rem',
            fontSize: '0.8rem',
            fontWeight: 600,
            background: saveMessage.type === 'ok' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(225, 29, 72, 0.1)',
            color: saveMessage.type === 'ok' ? '#047857' : '#BE123C',
            borderBottom: '1px solid var(--admin-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>{saveMessage.text}</span>
          <button type="button" className="modal-close" onClick={() => setSaveMessage(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Three-Panel Workspace */}
      <div style={{ display: 'flex', minHeight: 580, position: 'relative' }}>
        {/* Left Panel — Layers & Structure */}
        {showLeftPanel && (
          <aside
            style={{
              width: 245,
              flexShrink: 0,
              borderRight: '1px solid var(--admin-border)',
              background: 'var(--admin-surface-subtle)',
              padding: '0.85rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
              overflowY: 'auto',
              maxHeight: 620,
            }}
          >
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--admin-text-muted)', marginBottom: '0.45rem' }}>
                Floor Filter
              </div>
              <select
                className="form-input"
                value={floorFilter}
                onChange={(e) => setFloorFilter(e.target.value)}
              >
                <option value="all">All Floors ({draftNodes.length} nodes)</option>
                {availableFloors.map((f) => (
                  <option key={f} value={f}>Floor {f}</option>
                ))}
              </select>
            </div>

            {venueFloors.length > 0 && (
              <div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--admin-text-muted)', marginBottom: '0.45rem' }}>
                  Calibrated Floor Plan
                </div>
                <select
                  className="form-input"
                  value={activeFloorPlan?.id ?? ''}
                  onChange={(e) => {
                    const found = venueFloors.find((vf) => vf.id === e.target.value) ?? null;
                    setActiveFloorPlan(found);
                  }}
                >
                  <option value="">None (Hide Overlay)</option>
                  {venueFloors.map((vf) => (
                    <option key={vf.id} value={vf.id}>
                      {vf.label} ({vf.width_meters.toFixed(0)}m × {vf.height_meters.toFixed(0)}m)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--admin-text-muted)', marginBottom: '0.45rem' }}>
                Map Layers
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.82rem' }}>
                {[
                  { key: 'paths' as const, label: `Paths (${draftEdges.length})`, color: '#2563EB' },
                  { key: 'nodes' as const, label: `Waypoints (${draftNodes.filter((n) => n.type === 'path').length})`, color: '#475569' },
                  { key: 'qrAnchors' as const, label: `QR & Entrances (${draftNodes.filter((n) => n.type === 'entrance').length})`, color: '#0D9488' },
                  { key: 'buildings' as const, label: `Buildings (${buildings.length})`, color: '#2563EB' },
                  { key: 'exhibitors' as const, label: `Exhibitors (${exhibitors.length})`, color: '#7C3AED' },
                  { key: 'facilities' as const, label: `Facilities (${facilities.length})`, color: '#EA580C' },
                ].map((item) => (
                  <label
                    key={item.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.35rem 0.5rem',
                      borderRadius: '0.4rem',
                      background: 'var(--admin-surface)',
                      border: '1px solid var(--admin-border)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={layers[item.key]}
                      onChange={(e) => setLayers((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                    />
                    <span style={{ width: 8, height: 8, borderRadius: '9999px', background: item.color, flexShrink: 0 }} />
                    <span style={{ color: 'var(--admin-text)', fontWeight: 500, flex: 1 }}>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--admin-text-muted)', marginBottom: '0.45rem' }}>
                Quick Jump
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                {draftNodes
                  .filter((n) => n.type !== 'path')
                  .slice(0, 14)
                  .map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setSelected({ kind: 'node', id: n.id });
                        setShowRightPanel(true);
                        focusCoords(n.latitude, n.longitude);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.35rem 0.5rem',
                        borderRadius: '0.35rem',
                        border: 'none',
                        background: selected?.kind === 'node' && selected.id === n.id ? 'var(--admin-primary-soft)' : 'transparent',
                        color: 'var(--admin-text-secondary)',
                        fontSize: '0.78rem',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <Navigation2 size={12} color={NODE_COLORS[n.type]} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.label}</span>
                    </button>
                  ))}
              </div>
            </div>
          </aside>
        )}

        {/* Center — Map Canvas */}
        <div style={{ flex: 1, position: 'relative', minWidth: 0 }}>
          <div
            ref={mapContainerRef}
            style={{
              width: '100%',
              height: '100%',
              minHeight: 580,
              cursor:
                activeTool === 'add-node' || activeTool === 'add-building' || activeTool === 'add-qr'
                  ? 'crosshair'
                  : activeTool === 'connect'
                  ? 'cell'
                  : 'grab',
            }}
          />

          {/* Floating Mode Hint */}
          {activeTool !== 'select' && activeTool !== 'pan' && (
            <div
              style={{
                position: 'absolute',
                top: 12,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 450,
                background: '#0F172A',
                color: '#FFFFFF',
                padding: '0.4rem 0.85rem',
                borderRadius: '9999px',
                fontSize: '0.78rem',
                fontWeight: 600,
                boxShadow: '0 4px 12px rgba(15, 23, 42, 0.25)',
              }}
            >
              {activeTool === 'connect'
                ? connectSourceId
                  ? 'Click destination node to connect path'
                  : 'Click starting node to begin connection'
                : `Click anywhere on the map to place ${activeTool.replace('add-', '')}`}
            </div>
          )}

          {/* Floating Zoom & Tile Controls */}
          <div
            style={{
              position: 'absolute',
              right: 12,
              bottom: 16,
              zIndex: 450,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
            }}
          >
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              onClick={() => setTileMode((m) => (m === 'satellite' ? 'street' : 'satellite'))}
              title="Switch Satellite / Street Map"
              style={{ background: '#FFFFFF', boxShadow: 'var(--shadow-md)' }}
            >
              {tileMode === 'satellite' ? <MapIcon size={15} /> : <Satellite size={15} />}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              onClick={() => mapRef.current?.zoomIn()}
              title="Zoom in"
              style={{ background: '#FFFFFF', boxShadow: 'var(--shadow-md)' }}
            >
              <ZoomIn size={15} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              onClick={() => mapRef.current?.zoomOut()}
              title="Zoom out"
              style={{ background: '#FFFFFF', boxShadow: 'var(--shadow-md)' }}
            >
              <ZoomOut size={15} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              onClick={fitVenue}
              title="Fit venue graph"
              style={{ background: '#FFFFFF', boxShadow: 'var(--shadow-md)' }}
            >
              <Maximize2 size={15} />
            </button>
          </div>
        </div>

        {/* Right Panel — Inspector / Validate / Publish */}
        {showRightPanel && (
          <aside
            style={{
              width: 300,
              flexShrink: 0,
              borderLeft: '1px solid var(--admin-border)',
              background: 'var(--admin-surface)',
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
              overflowY: 'auto',
              maxHeight: 620,
            }}
          >
            <div style={{ display: 'flex', gap: '0.3rem', borderBottom: '1px solid var(--admin-border)', paddingBottom: '0.55rem' }}>
              {(['inspector', 'validate', 'publish'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`btn btn-sm ${rightTab === tab ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ flex: 1, fontSize: '0.72rem', textTransform: 'capitalize' }}
                  onClick={() => setRightTab(tab)}
                >
                  {tab === 'validate'
                    ? `Validate (${validationReport.errors.length})`
                    : tab}
                </button>
              ))}
            </div>

            {rightTab === 'validate' ? (
              <MapValidationPanel
                report={validationReport}
                onSelectIssue={(issue) => {
                  if (!issue.targetId) return;
                  if (issue.targetKind === 'node') {
                    setSelected({ kind: 'node', id: issue.targetId });
                    const n = draftNodes.find((x) => x.id === issue.targetId);
                    if (n) focusCoords(n.latitude, n.longitude);
                  } else if (issue.targetKind === 'feature') {
                    setSelected({ kind: 'feature', id: issue.targetId });
                  } else if (issue.targetKind === 'edge') {
                    setSelected({ kind: 'edge', id: issue.targetId });
                  }
                  setRightTab('inspector');
                }}
              />
            ) : rightTab === 'publish' ? (
              <PublishWorkflowPanel
                venueId={venueId}
                exhibitionId={exhibitionId}
                isDirty={isDirty}
                validation={validationReport}
                previewHref="/map"
                onSaveDraft={handleSaveChanges}
                onPublishedMessage={(msg) => setSaveMessage({ type: 'ok', text: msg })}
              />
            ) : selectedFeature ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: '0.86rem' }}>Feature Inspector</strong>
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm btn-icon"
                      title={lockedFeatureIds.has(selectedFeature.id) ? 'Unlock feature' : 'Lock feature'}
                      onClick={() =>
                        setLockedFeatureIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(selectedFeature.id)) next.delete(selectedFeature.id);
                          else next.add(selectedFeature.id);
                          return next;
                        })
                      }
                    >
                      {lockedFeatureIds.has(selectedFeature.id) ? <Lock size={14} /> : <Unlock size={14} />}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm btn-icon"
                      title="Duplicate feature"
                      onClick={duplicateSelectedFeature}
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Label / Booth Number</label>
                  <input
                    className="form-input"
                    disabled={lockedFeatureIds.has(selectedFeature.id)}
                    value={selectedFeature.label ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIndoorFeatures((prev) =>
                        prev.map((f) => (f.id === selectedFeature.id ? { ...f, label: val } : f))
                      );
                    }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Feature Type</label>
                  <select
                    className="form-input"
                    disabled={lockedFeatureIds.has(selectedFeature.id)}
                    value={selectedFeature.feature_type}
                    onChange={(e) => {
                      const val = e.target.value as IndoorFeatureType;
                      setIndoorFeatures((prev) =>
                        prev.map((f) => (f.id === selectedFeature.id ? { ...f, feature_type: val } : f))
                      );
                    }}
                  >
                    <option value="booth">Booth / Stall</option>
                    <option value="room">Room</option>
                    <option value="corridor">Corridor</option>
                    <option value="wall">Wall</option>
                    <option value="facility">Facility</option>
                    <option value="zone">Zone</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Linked Exhibitor / Store</label>
                  <select
                    className="form-input"
                    disabled={lockedFeatureIds.has(selectedFeature.id)}
                    value={selectedFeature.store_id ?? ''}
                    onChange={(e) => {
                      const val = e.target.value || null;
                      setIndoorFeatures((prev) =>
                        prev.map((f) => (f.id === selectedFeature.id ? { ...f, store_id: val } : f))
                      );
                    }}
                  >
                    <option value="">Unassigned</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  {!selectedFeature.id.startsWith('local-feat-') && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={async () => {
                        const saved = await upsertIndoorFeature(selectedFeature);
                        setIndoorFeatures((prev) => prev.map((f) => (f.id === saved.id ? saved : f)));
                        setSaveMessage({ type: 'ok', text: `Saved feature "${saved.label || saved.feature_type}".` });
                      }}
                    >
                      <Save size={13} /> Save Feature
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: '#E11D48' }}
                    disabled={lockedFeatureIds.has(selectedFeature.id)}
                    onClick={async () => {
                      if (!selectedFeature.id.startsWith('local-feat-')) {
                        await deleteIndoorFeature(selectedFeature.id);
                      }
                      setIndoorFeatures((prev) => prev.filter((f) => f.id !== selectedFeature.id));
                      setSelected(null);
                    }}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            ) : (
            <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--admin-border)', paddingBottom: '0.6rem' }}>
              <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--admin-text)' }}>
                {selectedNode
                  ? 'Node Inspector'
                  : selectedEdge
                  ? 'Path Edge Inspector'
                  : selectedStore
                  ? 'Destination Inspector'
                  : 'Graph Summary'}
              </span>
              {selected && (
                <button type="button" className="modal-close" onClick={() => setSelected(null)}>
                  <X size={15} />
                </button>
              )}
            </div>

            {selectedNode ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Name / Label</label>
                  <input
                    className="form-input"
                    value={selectedNode.label}
                    onChange={(e) => updateSelectedNode({ label: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Node Type</label>
                  <select
                    className="form-input"
                    value={selectedNode.type}
                    onChange={(e) => updateSelectedNode({ type: e.target.value as NodeType })}
                  >
                    <option value="path">Path Waypoint</option>
                    <option value="entrance">Entrance / QR Anchor</option>
                    <option value="poi">Building / POI</option>
                    <option value="store">Exhibitor / Store</option>
                    <option value="emergency">Emergency Exit</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Floor</label>
                  <input
                    className="form-input"
                    value={selectedNode.floor || '1'}
                    onChange={(e) => updateSelectedNode({ floor: e.target.value })}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div className="form-group">
                    <label className="form-label">Latitude</label>
                    <input
                      className="form-input"
                      type="number"
                      step="0.000001"
                      value={selectedNode.latitude}
                      onChange={(e) => updateSelectedNode({ latitude: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Longitude</label>
                    <input
                      className="form-input"
                      type="number"
                      step="0.000001"
                      value={selectedNode.longitude}
                      onChange={(e) => updateSelectedNode({ longitude: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.25rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ flex: 1 }}
                    onClick={() =>
                      onOpenQrCode({
                        id: selectedNode.id,
                        name: selectedNode.label,
                        type: selectedNode.type,
                        latitude: selectedNode.latitude,
                        longitude: selectedNode.longitude,
                        floor: selectedNode.floor || '1',
                      })
                    }
                  >
                    <QrCode size={14} /> QR Code
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={deleteSelectedNode}
                    title="Delete node"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ) : selectedEdge ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Distance (meters)</label>
                  <input
                    className="form-input"
                    type="number"
                    step="0.1"
                    value={selectedEdge.distance}
                    onChange={(e) => updateSelectedEdge({ distance: parseFloat(e.target.value) || 1 })}
                  />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedEdge.is_bidirectional}
                    onChange={(e) => updateSelectedEdge({ is_bidirectional: e.target.checked })}
                  />
                  Bidirectional pathway
                </label>
                <button type="button" className="btn btn-danger btn-sm" onClick={deleteSelectedEdge}>
                  <Trash2 size={14} /> Delete Path Connection
                </button>
              </div>
            ) : selectedStore ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {isFacilityStore(selectedStore) ? <Coffee size={16} color="#EA580C" /> : <StoreIcon size={16} color="#7C3AED" />}
                  <strong style={{ fontSize: '0.9rem' }}>{selectedStore.name}</strong>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--admin-text-secondary)' }}>
                  Floor: {selectedStore.floor || '1'}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--admin-text-muted)' }}>
                  {selectedStore.latitude?.toFixed(6)}, {selectedStore.longitude?.toFixed(6)}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.82rem', color: 'var(--admin-text-secondary)' }}>
                <p style={{ margin: 0 }}>
                  Click any node, path, or stall on the map to inspect or edit its properties.
                </p>
                <div style={{ padding: '0.75rem', borderRadius: '0.5rem', background: 'var(--admin-surface-subtle)', border: '1px solid var(--admin-border)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <div><strong>Nodes:</strong> {draftNodes.length}</div>
                  <div><strong>Edges:</strong> {draftEdges.length}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: orphanCount > 0 ? '#B45309' : '#047857', fontWeight: 600 }}>
                    {orphanCount > 0 ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
                    {orphanCount > 0 ? `${orphanCount} disconnected nodes` : 'All nodes connected'}
                  </div>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--admin-text-muted)', lineHeight: 1.5 }}>
                  <strong>Shortcuts:</strong> V (Select), H (Pan), N (Node), C (Connect), B (Building), Q (QR), Ctrl+Z / Ctrl+Y.
                </div>

                {/* In-Editor A→B Route Validator */}
                <div style={{ padding: '0.75rem', borderRadius: '0.5rem', background: 'var(--admin-surface-subtle)', border: '1px solid var(--admin-border)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--admin-text)' }}>
                    Route Validator (A → B)
                  </div>
                  <select
                    className="form-input"
                    value={testStartId}
                    onChange={(e) => setTestStartId(e.target.value)}
                  >
                    <option value="">Start node...</option>
                    {draftNodes.map((n) => (
                      <option key={n.id} value={n.id}>{n.label} (F{n.floor || '1'})</option>
                    ))}
                  </select>
                  <select
                    className="form-input"
                    value={testEndId}
                    onChange={(e) => setTestEndId(e.target.value)}
                  >
                    <option value="">End node...</option>
                    {draftNodes.map((n) => (
                      <option key={n.id} value={n.id}>{n.label} (F{n.floor || '1'})</option>
                    ))}
                  </select>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem' }}>
                    <input
                      type="checkbox"
                      checked={testAccessible}
                      onChange={(e) => setTestAccessible(e.target.checked)}
                    />
                    Accessible only (elevators/ramps)
                  </label>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      disabled={!testStartId || !testEndId}
                      onClick={() => {
                        const path = calculateShortestPath(testStartId, testEndId, draftNodes, draftEdges, [], {
                          accessibleOnly: testAccessible,
                        });
                        testRouteLayerRef.current?.clearLayers();
                        if (path.length === 0) {
                          setTestRouteResult({ status: 'none', steps: ['No valid route found.'] });
                          return;
                        }
                        const latLngs = path.map((n) => [n.latitude, n.longitude] as L.LatLngTuple);
                        if (testRouteLayerRef.current) {
                          L.polyline(latLngs, { color: '#E83E18', weight: 4, dashArray: '6 4' }).addTo(testRouteLayerRef.current);
                        }
                        const turns = generateTurnInstructions(path, draftEdges);
                        setTestRouteResult({ status: 'ok', steps: turns.map((t) => t.text) });
                      }}
                    >
                      Test Route
                    </button>
                    {testRouteResult && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          testRouteLayerRef.current?.clearLayers();
                          setTestRouteResult(null);
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {testRouteResult && (
                    <div style={{ fontSize: '0.72rem', color: testRouteResult.status === 'ok' ? '#047857' : '#BE123C' }}>
                      {testRouteResult.steps.map((s, idx) => (
                        <div key={idx}>• {s}</div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
            </>
            )}
          </aside>
        )}
      </div>

      <FloorPlanImportModal
        isOpen={isFloorImportOpen}
        onClose={() => setIsFloorImportOpen(false)}
        venueId={venueId}
        exhibitionId={exhibitionId}
        defaultCenter={
          persistedNodes[0]
            ? [persistedNodes[0].latitude, persistedNodes[0].longitude]
            : [6.535472, 80.401]
        }
        onFloorCalibrated={(floor) => {
          setVenueFloors((prev) => [...prev.filter((f) => f.id !== floor.id), floor]);
          setActiveFloorPlan(floor);
          setSaveMessage({ type: 'ok', text: `Floor plan "${floor.label}" calibrated & overlaid.` });
        }}
      />
    </section>
  );
}
