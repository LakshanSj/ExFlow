-- ============================================================
-- Universal Indoor Mapping System — Backward-Compatible Migration
-- Adds venue_buildings, venue_floors, indoor_features, and
-- local metric / accessibility / floor-transition columns.
-- Safe to run multiple times (idempotent).
-- ============================================================

-- 1. Normalized Buildings per Venue
CREATE TABLE IF NOT EXISTS public.venue_buildings (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id    uuid        NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  name        text        NOT NULL,
  code        text,
  center_lat  float8,
  center_lng  float8,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_venue_buildings_venue_id ON public.venue_buildings (venue_id);

-- 2. Floors & Calibrated Floor-Plan Assets
CREATE TABLE IF NOT EXISTS public.venue_floors (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id    uuid        NOT NULL REFERENCES public.venue_buildings(id) ON DELETE CASCADE,
  exhibition_id  uuid        REFERENCES public.exhibitions(id) ON DELETE CASCADE,
  label          text        NOT NULL DEFAULT 'Ground Floor',
  level_index    integer     NOT NULL DEFAULT 0,
  asset_url      text,
  asset_type     text        NOT NULL DEFAULT 'none', -- 'png' | 'jpg' | 'svg' | 'pdf' | 'dxf' | 'none'
  width_meters   float8      NOT NULL DEFAULT 60,
  height_meters  float8      NOT NULL DEFAULT 40,
  origin_lat     float8,
  origin_lng     float8,
  rotation_deg   float8      NOT NULL DEFAULT 0,
  bounds_geojson jsonb,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_venue_floors_building_id ON public.venue_floors (building_id);
CREATE INDEX IF NOT EXISTS idx_venue_floors_exhibition_id ON public.venue_floors (exhibition_id);

-- 3. Indoor Vector Features (walls, rooms, booths, corridors, zones, facilities)
CREATE TABLE IF NOT EXISTS public.indoor_features (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  floor_id         uuid        NOT NULL REFERENCES public.venue_floors(id) ON DELETE CASCADE,
  exhibition_id    uuid        REFERENCES public.exhibitions(id) ON DELETE CASCADE,
  feature_type     text        NOT NULL DEFAULT 'booth', -- 'wall'|'room'|'booth'|'corridor'|'zone'|'facility'
  label            text,
  geometry_meters  jsonb       NOT NULL,
  style            jsonb,
  store_id         uuid        REFERENCES public.stores(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_indoor_features_floor_id ON public.indoor_features (floor_id);
CREATE INDEX IF NOT EXISTS idx_indoor_features_exhibition_id ON public.indoor_features (exhibition_id);

-- 4. Extend navigation_nodes (nullable columns preserve existing records)
ALTER TABLE public.navigation_nodes
  ADD COLUMN IF NOT EXISTS floor_id      uuid REFERENCES public.venue_floors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS x_meters      float8,
  ADD COLUMN IF NOT EXISTS y_meters      float8,
  ADD COLUMN IF NOT EXISTS is_accessible boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_navigation_nodes_floor_id ON public.navigation_nodes (floor_id);

-- 5. Extend navigation_edges (nullable/defaulted columns preserve existing records)
ALTER TABLE public.navigation_edges
  ADD COLUMN IF NOT EXISTS is_accessible        boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_blocked           boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS transition_type      text DEFAULT 'walk', -- 'walk'|'stairs'|'elevator'|'escalator'
  ADD COLUMN IF NOT EXISTS floor_penalty_meters float8 NOT NULL DEFAULT 0;

-- 6. Extend stores (nullable columns preserve existing records)
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS floor_id  uuid REFERENCES public.venue_floors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS x_meters  float8,
  ADD COLUMN IF NOT EXISTS y_meters  float8;

CREATE INDEX IF NOT EXISTS idx_stores_floor_id ON public.stores (floor_id);

-- 7. Row Level Security Policies
ALTER TABLE public.venue_buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_floors    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.indoor_features ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view venue buildings" ON public.venue_buildings;
CREATE POLICY "Anyone can view venue buildings"
  ON public.venue_buildings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins and organizers manage venue buildings" ON public.venue_buildings;
CREATE POLICY "Admins and organizers manage venue buildings"
  ON public.venue_buildings FOR ALL
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.user_id = auth.uid() AND em.status = 'active'
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.user_id = auth.uid() AND em.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Anyone can view venue floors" ON public.venue_floors;
CREATE POLICY "Anyone can view venue floors"
  ON public.venue_floors FOR SELECT USING (true);

DROP POLICY IF EXISTS "Organizers manage venue floors" ON public.venue_floors;
CREATE POLICY "Organizers manage venue floors"
  ON public.venue_floors FOR ALL
  USING (
    public.is_admin()
    OR (exhibition_id IS NOT NULL AND public.can_access_exhibition(exhibition_id))
    OR (exhibition_id IS NULL AND EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.user_id = auth.uid() AND em.status = 'active'
    ))
  )
  WITH CHECK (
    public.is_admin()
    OR (exhibition_id IS NOT NULL AND public.can_access_exhibition(exhibition_id))
    OR (exhibition_id IS NULL AND EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.user_id = auth.uid() AND em.status = 'active'
    ))
  );

DROP POLICY IF EXISTS "Anyone can view indoor features" ON public.indoor_features;
CREATE POLICY "Anyone can view indoor features"
  ON public.indoor_features FOR SELECT USING (true);

DROP POLICY IF EXISTS "Organizers manage indoor features" ON public.indoor_features;
CREATE POLICY "Organizers manage indoor features"
  ON public.indoor_features FOR ALL
  USING (
    public.is_admin()
    OR (exhibition_id IS NOT NULL AND public.can_access_exhibition(exhibition_id))
    OR (exhibition_id IS NULL AND EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.user_id = auth.uid() AND em.status = 'active'
    ))
  )
  WITH CHECK (
    public.is_admin()
    OR (exhibition_id IS NOT NULL AND public.can_access_exhibition(exhibition_id))
    OR (exhibition_id IS NULL AND EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.user_id = auth.uid() AND em.status = 'active'
    ))
  );
