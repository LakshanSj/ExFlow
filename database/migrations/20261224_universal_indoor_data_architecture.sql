-- ============================================================================
-- ExFlow — Universal Indoor Map Data Architecture (Additive & Idempotent)
-- Builds on 20261224_universal_indoor_mapping.sql to add:
--   • floor_plan_assets (private original vs rendered/normalized assets)
--   • map_versions (draft / published / archived)
--   • floor_connectors (explicit cross-floor stairs/elevator/escalator/ramp)
--   • CHECK, UNIQUE, FK & referential integrity constraints
--   • Organization/venue-scoped RLS & private storage bucket policies
--   • Non-destructive backfill + manual review view for legacy nodes
-- ============================================================================

-- 1. Organization-aware venue authorization helper
CREATE OR REPLACE FUNCTION public.can_manage_venue(target_venue_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.venues v
      JOIN public.organization_members om
        ON om.organization_id = v.organization_id
      WHERE v.id = target_venue_id
        AND om.user_id = auth.uid()
        AND om.status = 'active'
    )
    OR EXISTS (
      SELECT 1
      FROM public.exhibitions e
      JOIN public.exhibition_members em
        ON em.exhibition_id = e.id
      WHERE e.venue_id = target_venue_id
        AND em.user_id = auth.uid()
        AND em.status = 'active'
    );
$$;

-- 2. Harden constraints on venue_buildings, venue_floors, indoor_features
ALTER TABLE public.venue_buildings
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_venue_buildings_venue_code
  ON public.venue_buildings (venue_id, code)
  WHERE code IS NOT NULL;

ALTER TABLE public.venue_floors
  DROP CONSTRAINT IF EXISTS chk_venue_floors_dimensions,
  ADD CONSTRAINT chk_venue_floors_dimensions CHECK (width_meters > 0 AND height_meters > 0),
  DROP CONSTRAINT IF EXISTS chk_venue_floors_asset_type,
  ADD CONSTRAINT chk_venue_floors_asset_type CHECK (
    asset_type IN ('none', 'png', 'jpg', 'jpeg', 'svg', 'pdf', 'dxf', 'dwg')
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_venue_floors_building_level_exhibition
  ON public.venue_floors (building_id, level_index, COALESCE(exhibition_id, '00000000-0000-0000-0000-000000000000'::uuid));

ALTER TABLE public.indoor_features
  DROP CONSTRAINT IF EXISTS chk_indoor_features_type,
  ADD CONSTRAINT chk_indoor_features_type CHECK (
    feature_type IN (
      'wall', 'corridor', 'room', 'booth', 'entrance', 'exit',
      'facility', 'emergency', 'stairs', 'elevator', 'escalator',
      'label', 'zone'
    )
  );

-- 3. Map Versions (draft / published / archived)
CREATE TABLE IF NOT EXISTS public.map_versions (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id        uuid        NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  exhibition_id   uuid        REFERENCES public.exhibitions(id) ON DELETE CASCADE,
  version_number  integer     NOT NULL DEFAULT 1 CHECK (version_number > 0),
  status          text        NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  notes           text,
  published_at    timestamptz,
  published_by    uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_map_versions_venue_exhibition
  ON public.map_versions (venue_id, exhibition_id, status);

CREATE UNIQUE INDEX IF NOT EXISTS uq_map_versions_number
  ON public.map_versions (venue_id, COALESCE(exhibition_id, '00000000-0000-0000-0000-000000000000'::uuid), version_number);

-- 4. Floor-Plan Assets (separates private original file from rendered/calibrated asset)
CREATE TABLE IF NOT EXISTS public.floor_plan_assets (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id       uuid        REFERENCES public.organizations(id) ON DELETE SET NULL,
  venue_id              uuid        NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  building_id           uuid        NOT NULL REFERENCES public.venue_buildings(id) ON DELETE CASCADE,
  floor_id              uuid        NOT NULL REFERENCES public.venue_floors(id) ON DELETE CASCADE,
  map_version_id        uuid        REFERENCES public.map_versions(id) ON DELETE SET NULL,
  file_format           text        NOT NULL CHECK (file_format IN ('png', 'jpg', 'jpeg', 'svg', 'pdf', 'dxf', 'dwg')),
  original_storage_path text        NOT NULL,
  rendered_url          text,
  pixel_width           integer     CHECK (pixel_width IS NULL OR pixel_width > 0),
  pixel_height          integer     CHECK (pixel_height IS NULL OR pixel_height > 0),
  file_size_bytes       bigint      CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  checksum_sha256       text,
  processing_status     text        NOT NULL DEFAULT 'ready' CHECK (processing_status IN ('pending', 'processing', 'ready', 'failed')),
  created_by            uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_floor_plan_assets_floor_id
  ON public.floor_plan_assets (floor_id);

-- 5. Floor Connectors (explicit cross-floor transitions)
CREATE TABLE IF NOT EXISTS public.floor_connectors (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id             uuid        NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  exhibition_id        uuid        REFERENCES public.exhibitions(id) ON DELETE CASCADE,
  from_floor_id        uuid        NOT NULL REFERENCES public.venue_floors(id) ON DELETE CASCADE,
  to_floor_id          uuid        NOT NULL REFERENCES public.venue_floors(id) ON DELETE CASCADE,
  from_node_id         uuid        NOT NULL REFERENCES public.navigation_nodes(id) ON DELETE CASCADE,
  to_node_id           uuid        NOT NULL REFERENCES public.navigation_nodes(id) ON DELETE CASCADE,
  connector_type       text        NOT NULL CHECK (connector_type IN ('stairs', 'elevator', 'escalator', 'ramp')),
  is_accessible        boolean     NOT NULL DEFAULT true,
  is_bidirectional     boolean     NOT NULL DEFAULT true,
  is_active            boolean     NOT NULL DEFAULT true,
  travel_time_seconds  integer     NOT NULL DEFAULT 30 CHECK (travel_time_seconds >= 0),
  floor_penalty_meters float8      NOT NULL DEFAULT 15 CHECK (floor_penalty_meters >= 0),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_floor_connectors_distinct_floors CHECK (from_floor_id <> to_floor_id),
  CONSTRAINT chk_floor_connectors_distinct_nodes  CHECK (from_node_id <> to_node_id)
);

CREATE INDEX IF NOT EXISTS idx_floor_connectors_floors
  ON public.floor_connectors (from_floor_id, to_floor_id);

-- 6. Prevent self-loop navigation edges
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_navigation_edges_no_self_loop'
  ) THEN
    ALTER TABLE public.navigation_edges
      ADD CONSTRAINT chk_navigation_edges_no_self_loop CHECK (from_node_id <> to_node_id);
  END IF;
END $$;

-- 7. Updated_at triggers
CREATE OR REPLACE TRIGGER venue_buildings_updated_at
  BEFORE UPDATE ON public.venue_buildings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER venue_floors_updated_at
  BEFORE UPDATE ON public.venue_floors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER indoor_features_updated_at
  BEFORE UPDATE ON public.indoor_features
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER map_versions_updated_at
  BEFORE UPDATE ON public.map_versions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER floor_plan_assets_updated_at
  BEFORE UPDATE ON public.floor_plan_assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE TRIGGER floor_connectors_updated_at
  BEFORE UPDATE ON public.floor_connectors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Tighten RLS policies for organization & exhibition isolation
ALTER TABLE public.map_versions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floor_plan_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floor_connectors  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins and organizers manage venue buildings" ON public.venue_buildings;
CREATE POLICY "Admins and organizers manage venue buildings"
  ON public.venue_buildings FOR ALL
  USING (public.can_manage_venue(venue_id))
  WITH CHECK (public.can_manage_venue(venue_id));

DROP POLICY IF EXISTS "Organizers manage venue floors" ON public.venue_floors;
CREATE POLICY "Organizers manage venue floors"
  ON public.venue_floors FOR ALL
  USING (
    public.is_admin()
    OR (exhibition_id IS NOT NULL AND public.can_access_exhibition(exhibition_id))
    OR EXISTS (
      SELECT 1 FROM public.venue_buildings vb
      WHERE vb.id = venue_floors.building_id AND public.can_manage_venue(vb.venue_id)
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (exhibition_id IS NOT NULL AND public.can_access_exhibition(exhibition_id))
    OR EXISTS (
      SELECT 1 FROM public.venue_buildings vb
      WHERE vb.id = venue_floors.building_id AND public.can_manage_venue(vb.venue_id)
    )
  );

DROP POLICY IF EXISTS "Anyone can view published map versions" ON public.map_versions;
CREATE POLICY "Anyone can view published map versions"
  ON public.map_versions FOR SELECT
  USING (status = 'published' OR public.can_manage_venue(venue_id));

DROP POLICY IF EXISTS "Organizers manage map versions" ON public.map_versions;
CREATE POLICY "Organizers manage map versions"
  ON public.map_versions FOR ALL
  USING (public.can_manage_venue(venue_id))
  WITH CHECK (public.can_manage_venue(venue_id));

DROP POLICY IF EXISTS "Organizers manage floor plan assets" ON public.floor_plan_assets;
CREATE POLICY "Organizers manage floor plan assets"
  ON public.floor_plan_assets FOR ALL
  USING (public.can_manage_venue(venue_id))
  WITH CHECK (public.can_manage_venue(venue_id));

DROP POLICY IF EXISTS "Anyone can view active floor connectors" ON public.floor_connectors;
CREATE POLICY "Anyone can view active floor connectors"
  ON public.floor_connectors FOR SELECT
  USING (is_active = true OR public.can_manage_venue(venue_id));

DROP POLICY IF EXISTS "Organizers manage floor connectors" ON public.floor_connectors;
CREATE POLICY "Organizers manage floor connectors"
  ON public.floor_connectors FOR ALL
  USING (public.can_manage_venue(venue_id))
  WITH CHECK (public.can_manage_venue(venue_id));

-- 9. Private Storage Bucket for original floor-plan uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('floor-plan-originals', 'floor-plan-originals', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Authenticated organizers read floor plan originals" ON storage.objects;
CREATE POLICY "Authenticated organizers read floor plan originals"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'floor-plan-originals'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.floor_plan_assets fpa
        WHERE fpa.original_storage_path = storage.objects.name
          AND public.can_manage_venue(fpa.venue_id)
      )
    )
  );

DROP POLICY IF EXISTS "Authenticated organizers upload floor plan originals" ON storage.objects;
CREATE POLICY "Authenticated organizers upload floor plan originals"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'floor-plan-originals'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.organization_members om
        WHERE om.user_id = auth.uid() AND om.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.exhibition_members em
        WHERE em.user_id = auth.uid() AND em.status = 'active'
      )
    )
  );

-- 10. Non-destructive backward-compatible backfill & manual review view
-- Create a default "Main Building" for any existing venue without buildings
INSERT INTO public.venue_buildings (venue_id, organization_id, name, code)
SELECT v.id, v.organization_id, COALESCE(v.name, 'Main Building'), 'MAIN'
FROM public.venues v
WHERE NOT EXISTS (
  SELECT 1 FROM public.venue_buildings vb WHERE vb.venue_id = v.id
);

-- Create a default Ground Floor for each building without floors
INSERT INTO public.venue_floors (building_id, label, level_index, asset_type, width_meters, height_meters)
SELECT vb.id, 'Ground Floor', 0, 'none', 60, 40
FROM public.venue_buildings vb
WHERE NOT EXISTS (
  SELECT 1 FROM public.venue_floors vf WHERE vf.building_id = vb.id
);

-- Safely associate legacy navigation_nodes that have a venue_id and no floor_id yet
UPDATE public.navigation_nodes nn
SET floor_id = vf.id
FROM public.venue_buildings vb
JOIN public.venue_floors vf ON vf.building_id = vb.id AND vf.level_index = 0
WHERE nn.floor_id IS NULL
  AND nn.venue_id IS NOT NULL
  AND vb.venue_id = nn.venue_id;

-- View identifying historical nodes that require manual review (missing venue/exhibition or coords)
CREATE OR REPLACE VIEW public.indoor_migration_manual_review AS
SELECT
  nn.id,
  nn.label,
  nn.venue_id,
  nn.exhibition_id,
  nn.floor,
  nn.floor_id,
  nn.latitude,
  nn.longitude,
  CASE
    WHEN nn.venue_id IS NULL AND nn.exhibition_id IS NULL THEN 'missing_venue_and_exhibition'
    WHEN nn.floor_id IS NULL THEN 'missing_floor_id_mapping'
    WHEN nn.x_meters IS NULL OR nn.y_meters IS NULL THEN 'pending_local_metric_calibration'
    ELSE 'ok'
  END AS review_reason
FROM public.navigation_nodes nn
WHERE nn.venue_id IS NULL
   OR nn.floor_id IS NULL
   OR nn.x_meters IS NULL
   OR nn.y_meters IS NULL;

-- 11. Explicit PostgREST role grants (RLS enforces row-level isolation)
GRANT SELECT ON public.venue_buildings   TO anon, authenticated;
GRANT SELECT ON public.venue_floors      TO anon, authenticated;
GRANT SELECT ON public.indoor_features   TO anon, authenticated;
GRANT SELECT ON public.map_versions      TO anon, authenticated;
GRANT SELECT ON public.floor_connectors  TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON public.venue_buildings   TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.venue_floors      TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.indoor_features   TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.map_versions      TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.floor_connectors  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.floor_plan_assets TO authenticated;
GRANT SELECT ON public.indoor_migration_manual_review    TO authenticated;
