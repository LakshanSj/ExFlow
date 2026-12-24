import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Upload,
  Crosshair,
  CheckCircle2,
  AlertTriangle,
  X,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileText,
  Ruler,
} from 'lucide-react';
import { sanitizeSvgContent } from '../../../engine/importers/svgSanitizer';
import { parseAsciiDxf } from '../../../engine/importers/dxfImporter';
import {
  calibrateFloorFromTwoGeoPoints,
  calibrateFloorFromReferenceDistance,
  computeFloorCornerBounds,
  validateCalibration,
} from '../../../engine/coordinates/indoorTransform';
import {
  buildFloorPlanStoragePath,
  createVenueBuilding,
  fetchFloorsForBuilding,
  fetchVenueBuildings,
  uploadFloorPlanAsset,
  upsertFloorPlanAsset,
  upsertVenueFloor,
} from '../../../services/indoorMapService';
import { supabase, type FloorAssetType, type VenueBuildingRecord, type VenueFloor } from '../../../lib/supabase';

interface FloorPlanImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  venueId: string | null;
  exhibitionId: string | null;
  defaultCenter: [number, number];
  onFloorCalibrated: (floor: VenueFloor) => void;
}

interface PixelPoint {
  x: number;
  y: number;
}

interface GeoPoint {
  lat: number;
  lng: number;
}

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function FloorPlanImportModal({
  isOpen,
  onClose,
  venueId,
  exhibitionId,
  defaultCenter,
  onFloorCalibrated,
}: FloorPlanImportModalProps) {
  const [buildings, setBuildings] = useState<VenueBuildingRecord[]>([]);
  const [existingFloors, setExistingFloors] = useState<VenueFloor[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [newBuildingName, setNewBuildingName] = useState('Main Hall');
  const [floorLabel, setFloorLabel] = useState('Ground Floor');
  const [levelIndex, setLevelIndex] = useState<number>(0);

  const [assetType, setAssetType] = useState<FloorAssetType>('none');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [renderedBlob, setRenderedBlob] = useState<Blob | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [assetFileName, setAssetFileName] = useState<string>('floor-plan.png');
  const [imgSize, setImgSize] = useState<{ width: number; height: number }>({
    width: 1000,
    height: 700,
  });

  // PDF multi-page state
  const [pdfPageCount, setPdfPageCount] = useState<number>(0);
  const [pdfSelectedPage, setPdfSelectedPage] = useState<number>(1);
  const [renderingPdf, setRenderingPdf] = useState(false);

  // Drag & drop + zoom/pan preview state
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [previewZoom, setPreviewZoom] = useState<number>(1);

  // Calibration mode & state
  const [calibrationMode, setCalibrationMode] = useState<'two-point-geo' | 'reference-distance'>(
    'two-point-geo'
  );
  const [referenceDistanceMeters, setReferenceDistanceMeters] = useState<number>(30);
  const [manualRotationDeg, setManualRotationDeg] = useState<number>(0);
  const [activePinMode, setActivePinMode] = useState<'A' | 'B'>('A');
  const [pxA, setPxA] = useState<PixelPoint>({ x: 150, y: 105 });
  const [pxB, setPxB] = useState<PixelPoint>({ x: 850, y: 595 });
  const [geoA, setGeoA] = useState<GeoPoint>({
    lat: defaultCenter[0] + 0.0002,
    lng: defaultCenter[1] - 0.0002,
  });
  const [geoB, setGeoB] = useState<GeoPoint>({
    lat: defaultCenter[0] - 0.0002,
    lng: defaultCenter[1] + 0.0002,
  });

  const [saving, setSaving] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [error, setError] = useState('');

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerARef = useRef<L.CircleMarker | null>(null);
  const markerBRef = useRef<L.CircleMarker | null>(null);
  const previewPolyRef = useRef<L.Polygon | null>(null);

  useEffect(() => {
    if (!isOpen || !venueId) return;
    fetchVenueBuildings(venueId).then((list) => {
      setBuildings(list);
      if (list.length > 0 && !selectedBuildingId) {
        setSelectedBuildingId(list[0].id);
      }
    });
  }, [isOpen, venueId, selectedBuildingId]);

  useEffect(() => {
    if (!isOpen || !selectedBuildingId) {
      setExistingFloors([]);
      return;
    }
    fetchFloorsForBuilding(selectedBuildingId).then(setExistingFloors);
  }, [isOpen, selectedBuildingId]);

  const normA = {
    u: pxA.x / Math.max(1, imgSize.width),
    v: pxA.y / Math.max(1, imgSize.height),
  };
  const normB = {
    u: pxB.x / Math.max(1, imgSize.width),
    v: pxB.y / Math.max(1, imgSize.height),
  };
  const aspect = imgSize.width / Math.max(1, imgSize.height);

  const calibration =
    calibrationMode === 'two-point-geo'
      ? calibrateFloorFromTwoGeoPoints(normA, geoA, normB, geoB, aspect)
      : calibrateFloorFromReferenceDistance(
          normA,
          normB,
          referenceDistanceMeters,
          aspect,
          { lat: defaultCenter[0], lng: defaultCenter[1] },
          manualRotationDeg
        );

  const validation = validateCalibration(calibration, normA, normB);
  const existingMatchingFloor = existingFloors.find((f) => f.level_index === levelIndex);

  // Initialize Leaflet mini-map for picking Geo Point A and Point B
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;
    if (mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: defaultCenter,
      zoom: 19,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 22,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerARef.current = null;
      markerBRef.current = null;
      previewPolyRef.current = null;
    };
  }, [isOpen, defaultCenter]);

  // Wire map click to activePinMode ('A' or 'B')
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (calibrationMode !== 'two-point-geo') return;
      const pt = { lat: e.latlng.lat, lng: e.latlng.lng };
      if (activePinMode === 'A') {
        setGeoA(pt);
        setActivePinMode('B');
      } else {
        setGeoB(pt);
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [activePinMode, calibrationMode]);

  // Update markers & calibrated footprint polygon on mini-map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markerARef.current?.remove();
    markerBRef.current?.remove();
    previewPolyRef.current?.remove();

    if (calibrationMode === 'two-point-geo') {
      markerARef.current = L.circleMarker([geoA.lat, geoA.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: '#E83E18',
        fillOpacity: 1,
      })
        .bindTooltip('A', { permanent: true, direction: 'top' })
        .addTo(map);

      markerBRef.current = L.circleMarker([geoB.lat, geoB.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: '#0D9488',
        fillOpacity: 1,
      })
        .bindTooltip('B', { permanent: true, direction: 'top' })
        .addTo(map);
    }

    const corners = computeFloorCornerBounds({
      widthMeters: calibration.widthMeters,
      heightMeters: calibration.heightMeters,
      originLat: calibration.originLat,
      originLng: calibration.originLng,
      rotationDeg: calibration.rotationDeg,
    });

    previewPolyRef.current = L.polygon(
      [
        [corners.topLeft.lat, corners.topLeft.lng],
        [corners.topRight.lat, corners.topRight.lng],
        [corners.bottomRight.lat, corners.bottomRight.lng],
        [corners.bottomLeft.lat, corners.bottomLeft.lng],
      ],
      {
        color: '#E83E18',
        weight: 2,
        dashArray: '5 5',
        fillColor: '#E83E18',
        fillOpacity: 0.12,
      }
    ).addTo(map);
  }, [geoA, geoB, calibration, calibrationMode]);

  if (!isOpen) return null;

  const renderPdfPage = async (file: File, pageNumber: number) => {
    setRenderingPdf(true);
    setError('');
    try {
      const { renderPdfPageToPng } = await import('../../../engine/importers/pdfImporter');
      const rendered = await renderPdfPageToPng(file, pageNumber);
      setPdfPageCount(rendered.numPages);
      setPdfSelectedPage(rendered.pageNumber);
      setAssetType('pdf');
      setPreviewUrl(rendered.previewUrl);
      setRenderedBlob(rendered.blob);
      setImgSize({ width: rendered.width, height: rendered.height });
      setPxA({ x: rendered.width * 0.15, y: rendered.height * 0.15 });
      setPxB({ x: rendered.width * 0.85, y: rendered.height * 0.85 });
      setPreviewZoom(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to render PDF page.');
    } finally {
      setRenderingPdf(false);
    }
  };

  const processSelectedFile = async (file: File) => {
    setError('');
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('File exceeds the 25 MB limit. Please compress or export a lighter floor plan.');
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    setAssetFileName(file.name);
    setOriginalFile(file);
    setPdfPageCount(0);
    setPdfSelectedPage(1);
    setPreviewZoom(1);

    try {
      if (ext === 'svg') {
        const raw = await file.text();
        const sanitized = sanitizeSvgContent(raw);
        setAssetType('svg');
        setPreviewUrl(sanitized.dataUrl);
        setRenderedBlob(new Blob([sanitized.svgText], { type: 'image/svg+xml' }));
        setImgSize({ width: sanitized.viewBoxWidth, height: sanitized.viewBoxHeight });
        setPxA({ x: sanitized.viewBoxWidth * 0.15, y: sanitized.viewBoxHeight * 0.15 });
        setPxB({ x: sanitized.viewBoxWidth * 0.85, y: sanitized.viewBoxHeight * 0.85 });
      } else if (ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp') {
        const objUrl = URL.createObjectURL(file);
        const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
          const img = new Image();
          img.onload = () =>
            resolve({ width: img.naturalWidth || 1000, height: img.naturalHeight || 700 });
          img.onerror = () => reject(new Error('Could not decode image file.'));
          img.src = objUrl;
        });
        setAssetType(ext === 'png' ? 'png' : 'jpg');
        setPreviewUrl(objUrl);
        setRenderedBlob(file);
        setImgSize(dims);
        setPxA({ x: dims.width * 0.15, y: dims.height * 0.15 });
        setPxB({ x: dims.width * 0.85, y: dims.height * 0.85 });
      } else if (ext === 'pdf') {
        await renderPdfPage(file, 1);
      } else if (ext === 'dxf') {
        const rawDxf = await file.text();
        const parsed = parseAsciiDxf(rawDxf, 60);
        if (parsed.features.length === 0) {
          throw new Error('No LINE or LWPOLYLINE entities found in this ASCII DXF file.');
        }
        const vbW = Math.max(100, Math.round(parsed.widthMeters * 10));
        const vbH = Math.max(100, Math.round(parsed.heightMeters * 10));
        const svgShapes = parsed.features
          .map((f) => {
            const pts = f.points
              .map((p) => `${(p.x * 10).toFixed(1)},${(p.y * 10).toFixed(1)}`)
              .join(' ');
            return f.closed
              ? `<polygon points="${pts}" fill="rgba(232,62,24,0.12)" stroke="#111111" stroke-width="2" />`
              : `<polyline points="${pts}" fill="none" stroke="#111111" stroke-width="2.5" />`;
          })
          .join('');
        const dxfSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}">${svgShapes}</svg>`;
        const sanitized = sanitizeSvgContent(dxfSvg);
        setAssetType('dxf');
        setPreviewUrl(sanitized.dataUrl);
        setRenderedBlob(new Blob([sanitized.svgText], { type: 'image/svg+xml' }));
        setImgSize({ width: sanitized.viewBoxWidth, height: sanitized.viewBoxHeight });
        setPxA({ x: sanitized.viewBoxWidth * 0.15, y: sanitized.viewBoxHeight * 0.15 });
        setPxB({ x: sanitized.viewBoxWidth * 0.85, y: sanitized.viewBoxHeight * 0.85 });
      } else if (ext === 'dwg') {
        setError(
          'Native .dwg files are not yet supported directly in the browser. Please export as PDF, SVG, PNG, or ASCII DXF.'
        );
      } else {
        setError('Unsupported file format. Please upload PNG, JPG, SVG, PDF, or ASCII DXF.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load floor-plan file.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await processSelectedFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processSelectedFile(file);
  };

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const fracX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const fracY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const pt = { x: fracX * imgSize.width, y: fracY * imgSize.height };
    if (activePinMode === 'A') {
      setPxA(pt);
    } else {
      setPxB(pt);
    }
  };

  const handleSave = async () => {
    setError('');
    if (!previewUrl || !renderedBlob) {
      setError('Please upload a PNG, JPG, SVG, PDF, or DXF floor plan first.');
      return;
    }
    if (!floorLabel.trim()) {
      setError('Please enter a floor label (e.g. Ground Floor).');
      return;
    }
    if (!validation.valid) {
      setError(validation.errors[0] || 'Calibration parameters are invalid.');
      return;
    }

    setSaving(true);
    try {
      setUploadProgressText('Uploading display floor plan...');
      const renderedFileName =
        assetType === 'pdf'
          ? `${assetFileName.replace(/\.pdf$/i, '')}_p${pdfSelectedPage}.png`
          : assetFileName;
      const uploadedUrl = await uploadFloorPlanAsset(renderedBlob, renderedFileName, exhibitionId);

      let buildingId = selectedBuildingId;
      if (!buildingId && venueId) {
        try {
          const created = await createVenueBuilding({
            venue_id: venueId,
            name: newBuildingName.trim() || 'Main Building',
            center_lat: defaultCenter[0],
            center_lng: defaultCenter[1],
          });
          buildingId = created.id;
        } catch {
          // Graceful fallback if migration is not yet applied
        }
      }

      const corners = computeFloorCornerBounds({
        widthMeters: calibration.widthMeters,
        heightMeters: calibration.heightMeters,
        originLat: calibration.originLat,
        originLng: calibration.originLng,
        rotationDeg: calibration.rotationDeg,
      });

      const localFloor: VenueFloor = {
        id: existingMatchingFloor?.id ?? `local-floor-${Date.now()}`,
        building_id: buildingId || 'local-building',
        exhibition_id: exhibitionId,
        label: floorLabel.trim(),
        level_index: levelIndex,
        asset_url: uploadedUrl,
        asset_type: assetType,
        width_meters: calibration.widthMeters,
        height_meters: calibration.heightMeters,
        origin_lat: calibration.originLat,
        origin_lng: calibration.originLng,
        rotation_deg: calibration.rotationDeg,
        bounds_geojson: corners as unknown as Record<string, unknown>,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      if (buildingId) {
        setUploadProgressText('Saving floor calibration...');
        try {
          const saved = await upsertVenueFloor({
            ...(existingMatchingFloor?.id ? { id: existingMatchingFloor.id } : {}),
            building_id: buildingId,
            exhibition_id: exhibitionId,
            label: localFloor.label,
            level_index: localFloor.level_index,
            asset_url: uploadedUrl,
            asset_type: assetType,
            width_meters: calibration.widthMeters,
            height_meters: calibration.heightMeters,
            origin_lat: calibration.originLat,
            origin_lng: calibration.originLng,
            rotation_deg: calibration.rotationDeg,
            bounds_geojson: localFloor.bounds_geojson,
          });

          // Retain private original file in floor-plan-originals when available
          if (originalFile && venueId && assetType !== 'none') {
            setUploadProgressText('Archiving private original asset...');
            const origPath = buildFloorPlanStoragePath({
              venueId,
              buildingId,
              floorId: saved.id,
              fileName: originalFile.name,
            });
            try {
              await supabase.storage
                .from('floor-plan-originals')
                .upload(origPath, originalFile, { upsert: true });
              await upsertFloorPlanAsset({
                organization_id: null,
                venue_id: venueId,
                building_id: buildingId,
                floor_id: saved.id,
                map_version_id: null,
                file_format: assetType,
                original_storage_path: origPath,
                rendered_url: uploadedUrl,
                pixel_width: Math.round(imgSize.width),
                pixel_height: Math.round(imgSize.height),
                file_size_bytes: originalFile.size,
                checksum_sha256: null,
                processing_status: 'ready',
                created_by: null,
              });
            } catch {
              // Non-blocking if private bucket/table migration is not yet applied
            }
          }

          onFloorCalibrated(saved);
          onClose();
          return;
        } catch (dbErr) {
          console.warn('Database floor save fallback to active editor overlay:', dbErr);
        }
      }

      onFloorCalibrated(localFloor);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save calibrated floor plan.');
    } finally {
      setSaving(false);
      setUploadProgressText('');
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#111111]/15 bg-[#F5F4F0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D8D6D1] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E83E18]/10 text-[#E83E18]">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111111]">
                Import & Calibrate Floor Plan
              </h2>
              <p className="text-xs text-[#666666]">
                Supports PNG, JPG, sanitized SVG, multi-page PDF, and ASCII DXF (max 25 MB)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#666666] hover:bg-black/5 hover:text-[#111111]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-6 lg:grid-cols-2">
          {/* Left: Floor metadata + Drag/Drop + Interactive Zoom/Pan Preview */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#D8D6D1] bg-white p-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111111]">
                  Building
                </label>
                {buildings.length > 0 ? (
                  <select
                    value={selectedBuildingId}
                    onChange={(e) => setSelectedBuildingId(e.target.value)}
                    className="w-full rounded-lg border border-[#D8D6D1] bg-[#F5F4F0] px-3 py-2 text-xs text-[#111111]"
                  >
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={newBuildingName}
                    onChange={(e) => setNewBuildingName(e.target.value)}
                    placeholder="Main Building"
                    className="w-full rounded-lg border border-[#D8D6D1] bg-[#F5F4F0] px-3 py-2 text-xs text-[#111111]"
                  />
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#111111]">
                    Floor Label
                  </label>
                  <input
                    type="text"
                    value={floorLabel}
                    onChange={(e) => setFloorLabel(e.target.value)}
                    className="w-full rounded-lg border border-[#D8D6D1] bg-[#F5F4F0] px-3 py-2 text-xs text-[#111111]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111111]">
                    Level
                  </label>
                  <input
                    type="number"
                    value={levelIndex}
                    onChange={(e) => setLevelIndex(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#D8D6D1] bg-[#F5F4F0] px-2 py-2 text-xs text-[#111111]"
                  />
                </div>
              </div>
            </div>

            {existingMatchingFloor && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Floor level {levelIndex} already has a saved plan ({existingMatchingFloor.label}). Saving will update the floor-plan overlay while preserving existing nodes and vector geometry.
                </span>
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={handleDrop}
              className={`rounded-xl border bg-white p-4 transition ${
                isDraggingOver ? 'border-[#E83E18] bg-[#E83E18]/5' : 'border-[#D8D6D1]'
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111111]">
                  1. Upload & Set Points A & B
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#111111]/90">
                  <Upload className="h-3.5 w-3.5" />
                  {previewUrl ? 'Replace Plan' : 'Choose File'}
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.dxf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {/* PDF Page Selector */}
              {pdfPageCount > 1 && originalFile && (
                <div className="mb-3 flex items-center justify-between rounded-lg border border-[#D8D6D1] bg-[#F5F4F0] px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#111111]">
                    <FileText className="h-3.5 w-3.5 text-[#E83E18]" />
                    PDF Page {pdfSelectedPage} of {pdfPageCount}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={renderingPdf || pdfSelectedPage <= 1}
                      onClick={() => renderPdfPage(originalFile, pdfSelectedPage - 1)}
                      className="rounded border border-[#D8D6D1] bg-white px-2 py-0.5 text-[11px] font-semibold disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={renderingPdf || pdfSelectedPage >= pdfPageCount}
                      onClick={() => renderPdfPage(originalFile, pdfSelectedPage + 1)}
                      className="rounded border border-[#D8D6D1] bg-white px-2 py-0.5 text-[11px] font-semibold disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}

              <div className="mb-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActivePinMode('A')}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    activePinMode === 'A'
                      ? 'bg-[#E83E18] text-white'
                      : 'border border-[#D8D6D1] bg-[#F5F4F0] text-[#111111]'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Point A
                </button>
                <button
                  type="button"
                  onClick={() => setActivePinMode('B')}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    activePinMode === 'B'
                      ? 'bg-[#0D9488] text-white'
                      : 'border border-[#D8D6D1] bg-[#F5F4F0] text-[#111111]'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Point B
                </button>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.max(0.5, z - 0.25))}
                    className="rounded border border-[#D8D6D1] bg-white p-1 text-[#111111]"
                    title="Zoom Out"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.min(3, z + 0.25))}
                    className="rounded border border-[#D8D6D1] bg-white p-1 text-[#111111]"
                    title="Zoom In"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(1)}
                    className="rounded border border-[#D8D6D1] bg-white p-1 text-[#111111]"
                    title="Fit / Reset View"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {previewUrl ? (
                <div className="max-h-72 overflow-auto rounded-lg border border-[#D8D6D1] bg-[#F5F4F0]">
                  <div
                    className="relative inline-block origin-top-left"
                    style={{ width: `${previewZoom * 100}%` }}
                  >
                    <img
                      src={previewUrl}
                      alt="Floor plan preview"
                      onClick={handleImageClick}
                      className="block w-full cursor-crosshair select-none"
                    />
                    <div
                      style={{
                        left: `${normA.u * 100}%`,
                        top: `${normA.v * 100}%`,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#E83E18] px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                    >
                      A
                    </div>
                    <div
                      style={{
                        left: `${normB.u * 100}%`,
                        top: `${normB.v * 100}%`,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0D9488] px-1.5 py-0.5 text-[10px] font-bold text-white shadow"
                    >
                      B
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-[#D8D6D1] bg-[#F5F4F0] px-4 text-center">
                  <Upload className="mb-2 h-7 w-7 text-[#666666]" />
                  <p className="text-xs font-medium text-[#111111]">
                    {renderingPdf ? 'Rendering PDF page...' : 'Drag & drop or choose a PNG, JPG, SVG, PDF, or DXF floor plan'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#666666]">
                    {Math.round(imgSize.width)} × {Math.round(imgSize.height)} px · SVGs are sanitized automatically
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right: Calibration Method (2-Point Geo vs Reference Distance) + Map Preview */}
          <div className="flex flex-col space-y-4">
            <div className="rounded-xl border border-[#D8D6D1] bg-white p-3">
              <div className="mb-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalibrationMode('two-point-geo')}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    calibrationMode === 'two-point-geo'
                      ? 'bg-[#111111] text-white'
                      : 'bg-[#F5F4F0] text-[#111111]'
                  }`}
                >
                  2-Point Map Align
                </button>
                <button
                  type="button"
                  onClick={() => setCalibrationMode('reference-distance')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    calibrationMode === 'reference-distance'
                      ? 'bg-[#111111] text-white'
                      : 'bg-[#F5F4F0] text-[#111111]'
                  }`}
                >
                  <Ruler className="h-3.5 w-3.5" />
                  Known Distance (m)
                </button>
              </div>

              {calibrationMode === 'reference-distance' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#111111]">
                      Real Distance A → B (meters)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={0.5}
                      value={referenceDistanceMeters}
                      onChange={(e) => setReferenceDistanceMeters(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#D8D6D1] bg-[#F5F4F0] px-2.5 py-1.5 text-xs text-[#111111]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#111111]">
                      Rotation (degrees)
                    </label>
                    <input
                      type="number"
                      step={1}
                      value={manualRotationDeg}
                      onChange={(e) => setManualRotationDeg(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#D8D6D1] bg-[#F5F4F0] px-2.5 py-1.5 text-xs text-[#111111]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 rounded-xl border border-[#D8D6D1] bg-white p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111111]">
                  {calibrationMode === 'two-point-geo'
                    ? '2. Click Matching Points A & B on Venue Map'
                    : '2. Calibrated Footprint Preview'}
                </span>
                {calibrationMode === 'two-point-geo' && (
                  <span className="text-[11px] text-[#666666]">
                    Active:{' '}
                    <strong className={activePinMode === 'A' ? 'text-[#E83E18]' : 'text-[#0D9488]'}>
                      Point {activePinMode}
                    </strong>
                  </span>
                )}
              </div>
              <div
                ref={mapContainerRef}
                className="h-64 w-full overflow-hidden rounded-lg border border-[#D8D6D1]"
              />
            </div>

            <div className="rounded-xl border border-[#D8D6D1] bg-white p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111111]">
                  <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                  Calibrated Footprint
                </div>
                <span className="font-mono text-xs text-[#111111]">
                  {calibration.widthMeters.toFixed(1)}m × {calibration.heightMeters.toFixed(1)}m ·{' '}
                  {calibration.rotationDeg.toFixed(1)}°
                </span>
              </div>
              {validation.warnings.map((w, idx) => (
                <p key={idx} className="mt-2 text-[11px] text-amber-700">
                  ⚠ {w}
                </p>
              ))}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#D8D6D1] bg-white px-6 py-4">
          <span className="text-xs text-[#666666]">
            {uploadProgressText || (previewUrl ? `Ready: ${assetFileName} (${Math.round(imgSize.width)}×${Math.round(imgSize.height)}px)` : 'No file selected')}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#D8D6D1] px-4 py-2 text-xs font-semibold text-[#111111] hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || renderingPdf || !validation.valid}
              className="rounded-xl bg-[#E83E18] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#d13512] disabled:opacity-50"
            >
              {saving ? 'Saving Floor Plan...' : 'Save & Apply Floor Plan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
