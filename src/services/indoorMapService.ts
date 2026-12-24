import {
  supabase,
  type VenueBuildingRecord,
  type VenueFloor,
  type IndoorFeature,
  type FloorAssetType,
  type MapVersion,
  type FloorPlanAsset,
  type FloorConnector,
} from '../lib/supabase';

/**
 * Checks gracefully whether the universal indoor mapping tables exist.
 * Returns true if venue_floors is queryable, false if the migration has not been applied yet.
 */
export async function checkIndoorSchemaReady(): Promise<boolean> {
  const { error } = await supabase.from('venue_floors').select('id').limit(1);
  if (!error) return true;
  if (error.code === '42P01' || error.message?.includes('does not exist')) {
    return false;
  }
  return false;
}

// ── Buildings ─────────────────────────────────────────────────────────────────

export async function fetchVenueBuildings(venueId: string): Promise<VenueBuildingRecord[]> {
  const { data, error } = await supabase
    .from('venue_buildings')
    .select('*')
    .eq('venue_id', venueId)
    .order('created_at', { ascending: true });

  if (error) {
    console.warn('fetchVenueBuildings fallback (migration may not be applied):', error.message);
    return [];
  }
  return (data ?? []) as VenueBuildingRecord[];
}

export async function createVenueBuilding(input: {
  venue_id: string;
  name: string;
  code?: string | null;
  center_lat?: number | null;
  center_lng?: number | null;
}): Promise<VenueBuildingRecord> {
  const { data, error } = await supabase
    .from('venue_buildings')
    .insert({
      venue_id: input.venue_id,
      name: input.name,
      code: input.code ?? null,
      center_lat: input.center_lat ?? null,
      center_lng: input.center_lng ?? null,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as VenueBuildingRecord;
}

// ── Floors ────────────────────────────────────────────────────────────────────

export async function fetchVenueFloorsForExhibition(
  exhibitionId: string | null,
  venueId?: string | null
): Promise<VenueFloor[]> {
  if (!exhibitionId && !venueId) return [];

  let query = supabase
    .from('venue_floors')
    .select('*')
    .order('level_index', { ascending: true });

  if (exhibitionId) {
    query = query.eq('exhibition_id', exhibitionId);
  }

  const { data, error } = await query;
  if (error) {
    console.warn('fetchVenueFloorsForExhibition fallback:', error.message);
    return [];
  }
  return (data ?? []) as VenueFloor[];
}

export async function fetchFloorsForBuilding(buildingId: string): Promise<VenueFloor[]> {
  const { data, error } = await supabase
    .from('venue_floors')
    .select('*')
    .eq('building_id', buildingId)
    .order('level_index', { ascending: true });

  if (error) {
    console.warn('fetchFloorsForBuilding fallback:', error.message);
    return [];
  }
  return (data ?? []) as VenueFloor[];
}

export async function upsertVenueFloor(
  floor: Partial<VenueFloor> & { building_id: string; label: string; level_index: number }
): Promise<VenueFloor> {
  const payload = {
    ...(floor.id ? { id: floor.id } : {}),
    building_id: floor.building_id,
    exhibition_id: floor.exhibition_id ?? null,
    label: floor.label,
    level_index: floor.level_index,
    asset_url: floor.asset_url ?? null,
    asset_type: (floor.asset_type ?? 'none') as FloorAssetType,
    width_meters: floor.width_meters ?? 60,
    height_meters: floor.height_meters ?? 40,
    origin_lat: floor.origin_lat ?? null,
    origin_lng: floor.origin_lng ?? null,
    rotation_deg: floor.rotation_deg ?? 0,
    bounds_geojson: floor.bounds_geojson ?? null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('venue_floors')
    .upsert(payload)
    .select('*')
    .single();

  if (error) throw error;
  return data as VenueFloor;
}

export async function deleteVenueFloor(floorId: string): Promise<void> {
  const { error } = await supabase.from('venue_floors').delete().eq('id', floorId);
  if (error) throw error;
}

// ── Indoor Vector Features ────────────────────────────────────────────────────

export async function fetchIndoorFeatures(
  floorId: string,
  exhibitionId?: string | null
): Promise<IndoorFeature[]> {
  let query = supabase.from('indoor_features').select('*').eq('floor_id', floorId);
  if (exhibitionId) {
    query = query.or(`exhibition_id.eq.${exhibitionId},exhibition_id.is.null`);
  }
  const { data, error } = await query.order('created_at', { ascending: true });
  if (error) {
    console.warn('fetchIndoorFeatures fallback:', error.message);
    return [];
  }
  return (data ?? []) as IndoorFeature[];
}

export async function upsertIndoorFeature(
  feature: Omit<IndoorFeature, 'id' | 'created_at' | 'updated_at'> & { id?: string }
): Promise<IndoorFeature> {
  const payload = {
    ...(feature.id ? { id: feature.id } : {}),
    floor_id: feature.floor_id,
    exhibition_id: feature.exhibition_id ?? null,
    feature_type: feature.feature_type,
    label: feature.label ?? null,
    geometry_meters: feature.geometry_meters,
    style: feature.style ?? null,
    store_id: feature.store_id ?? null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('indoor_features')
    .upsert(payload)
    .select('*')
    .single();

  if (error) throw error;
  return data as IndoorFeature;
}

export async function deleteIndoorFeature(featureId: string): Promise<void> {
  const { error } = await supabase.from('indoor_features').delete().eq('id', featureId);
  if (error) throw error;
}

// ── Floor-Plan Asset Upload Helper ────────────────────────────────────────────

/**
 * Uploads a floor-plan image (PNG/JPG/SVG data URL or File) to Supabase Storage.
 * Falls back cleanly to a data URL if the bucket is unavailable in local dev.
 */
export async function uploadFloorPlanAsset(
  file: Blob,
  fileName: string,
  exhibitionId: string | null
): Promise<string> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const folder = exhibitionId ? `exhibitions/${exhibitionId}` : 'shared';
  const path = `floor-plans/${folder}/${Date.now()}_${safeName}`;

  try {
    const { error: uploadError } = await supabase.storage
      .from('exhibition-assets')
      .upload(path, file, { upsert: true, contentType: file.type || undefined });

    if (!uploadError) {
      const { data: pub } = supabase.storage.from('exhibition-assets').getPublicUrl(path);
      if (pub?.publicUrl) return pub.publicUrl;
    }
  } catch (err) {
    console.warn('Storage upload fallback to data URL:', err);
  }

  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read floor-plan asset.'));
    reader.readAsDataURL(file);
  });
}

// ── Private Storage Path & Asset/Version/Connector Services ───────────────────

export function buildFloorPlanStoragePath(params: {
  organizationId?: string | null;
  venueId: string;
  buildingId: string;
  floorId: string;
  fileName: string;
}): string {
  const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const orgSegment = params.organizationId ?? 'unassigned-org';
  return `organizations/${orgSegment}/venues/${params.venueId}/buildings/${params.buildingId}/floors/${params.floorId}/${Date.now()}_${safeName}`;
}

export async function fetchMapVersions(
  venueId: string,
  exhibitionId?: string | null
): Promise<MapVersion[]> {
  let query = supabase
    .from('map_versions')
    .select('*')
    .eq('venue_id', venueId)
    .order('version_number', { ascending: false });

  if (exhibitionId) {
    query = query.eq('exhibition_id', exhibitionId);
  }

  const { data, error } = await query;
  if (error) {
    console.warn('fetchMapVersions fallback:', error.message);
    return [];
  }
  return (data ?? []) as MapVersion[];
}

export async function upsertMapVersion(
  version: Partial<MapVersion> & { venue_id: string; version_number: number }
): Promise<MapVersion> {
  const payload = {
    ...(version.id ? { id: version.id } : {}),
    venue_id: version.venue_id,
    exhibition_id: version.exhibition_id ?? null,
    version_number: version.version_number,
    status: version.status ?? 'draft',
    notes: version.notes ?? null,
    published_at: version.published_at ?? null,
    published_by: version.published_by ?? null,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from('map_versions')
    .upsert(payload)
    .select('*')
    .single();
  if (error) throw error;
  return data as MapVersion;
}

export async function fetchFloorPlanAssets(floorId: string): Promise<FloorPlanAsset[]> {
  const { data, error } = await supabase
    .from('floor_plan_assets')
    .select('*')
    .eq('floor_id', floorId)
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('fetchFloorPlanAssets fallback:', error.message);
    return [];
  }
  return (data ?? []) as FloorPlanAsset[];
}

export async function upsertFloorPlanAsset(
  asset: Omit<FloorPlanAsset, 'id' | 'created_at' | 'updated_at'> & { id?: string }
): Promise<FloorPlanAsset> {
  const { data, error } = await supabase
    .from('floor_plan_assets')
    .upsert({ ...asset, updated_at: new Date().toISOString() })
    .select('*')
    .single();
  if (error) throw error;
  return data as FloorPlanAsset;
}

export async function fetchFloorConnectors(
  venueId?: string | null,
  exhibitionId?: string | null
): Promise<FloorConnector[]> {
  if (!venueId && !exhibitionId) return [];
  let query = supabase
    .from('floor_connectors')
    .select('*')
    .eq('is_active', true);

  if (venueId) {
    query = query.eq('venue_id', venueId);
  }
  if (exhibitionId) {
    query = query.or(`exhibition_id.eq.${exhibitionId},exhibition_id.is.null`);
  }

  const { data, error } = await query;
  if (error) {
    console.warn('fetchFloorConnectors fallback:', error.message);
    return [];
  }
  return (data ?? []) as FloorConnector[];
}

export async function upsertFloorConnector(
  connector: Omit<FloorConnector, 'id' | 'created_at' | 'updated_at'> & { id?: string }
): Promise<FloorConnector> {
  const { data, error } = await supabase
    .from('floor_connectors')
    .upsert({ ...connector, updated_at: new Date().toISOString() })
    .select('*')
    .single();
  if (error) throw error;
  return data as FloorConnector;
}

export async function deleteFloorConnector(connectorId: string): Promise<void> {
  const { error } = await supabase.from('floor_connectors').delete().eq('id', connectorId);
  if (error) throw error;
}
