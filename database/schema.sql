-- ============================================================
-- Exhibition Navigation System â€” Full Database Schema
-- Single merged file. Run this once in Supabase SQL Editor.
-- 
-- Execution order:
--   Â§1  Core tables & triggers     (schema.sql + fixes)
--   Â§2  Admin module tables        (admin_schema.sql)
--   Â§3  Store extensions           (store_module_schema.sql)
--   Â§4  Exhibition extensions      (exhibition_module_schema.sql)
--   Â§5  Analytics                  (analytics_schema.sql)
--   Â§6  Row-level security (all)   (fix_rls_update.sql + patches)
--   Â§7  Admin RPC functions        (allow_admin_*)
--   Â§8  Store admin policies       (allow_store_admins + add_store_admin_id)
--   Â§9  Realtime publications      (realtime_subscription.sql)
--   Â§10 Performance indexes        (optimize_user_model.sql â€” updated)
--   Â§11 Visitor session helpers    (cleanup fn + disable note)
-- ============================================================


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§1  CORE TABLES & HELPER FUNCTIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 1.1  PROFILES TABLE
--      Extends auth.users with app data
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.profiles (
  id           uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name         text,
  email        text,                                 -- mirrors auth.users.email
  phone        text,
  role         text        NOT NULL DEFAULT 'visitor',  -- 'visitor' | 'admin' | 'store_admin'
  avatar_url   text,
  is_anonymous boolean     NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.profiles IS 'Extended user profile linked to Supabase Auth';

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 1.2  VISITOR LOCATIONS TABLE
--      Live GPS positions (auth + anonymous)
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.visitor_locations (
  id          uuid      PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid      REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id  text,                   -- fallback key for anonymous visitors
  latitude    float8    NOT NULL,
  longitude   float8    NOT NULL,
  accuracy    float8,                 -- GPS accuracy in metres
  updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.visitor_locations IS
  'Real-time visitor GPS locations. user_id for authenticated users, session_id for anonymous.';

-- Unique constraint required for authenticated upsert
ALTER TABLE public.visitor_locations
  DROP CONSTRAINT IF EXISTS visitor_locations_user_id_key;

ALTER TABLE public.visitor_locations
  ADD CONSTRAINT visitor_locations_user_id_key UNIQUE (user_id);

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 1.3  HELPER: is_admin()
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 1.4  HELPER: is_store_admin()
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.is_store_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'store_admin'
  );
$$;

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 1.5  TRIGGER: auto-create profile on signup
--      Uses auth.users.is_anonymous natively
--      and also captures email
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email, is_anonymous)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data->>'name', 'Visitor'),
    new.email,
    COALESCE(new.is_anonymous, false)   -- reads the native auth.users column
  );
  RETURN new;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 1.6  TRIGGER: auto-update updated_at
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  new.updated_at = now();
  RETURN new;
END;
$$;

CREATE OR REPLACE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Backfill email for existing users who signed up before the email column existed
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id AND p.email IS NULL;

-- Backfill is_anonymous for any rows incorrectly marked as registered
UPDATE public.profiles
SET is_anonymous = true
WHERE id IN (
  SELECT id FROM auth.users WHERE is_anonymous = true
);

-- Backfill profile rows for users that existed before the trigger was created
INSERT INTO public.profiles (id, name, email, is_anonymous, role)
SELECT
  u.id,
  COALESCE(u.raw_user_meta_data->>'name', 'Visitor'),
  u.email,
  COALESCE((u.raw_user_meta_data->>'is_anonymous')::boolean, false),
  'visitor'
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id);


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§2  ADMIN MODULE TABLES
--     Categories, Exhibitions, Stores, Announcements,
--     Navigation Nodes & Edges
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 2.1  CATEGORIES
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.categories (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text        NOT NULL,
  icon       text,       -- lucide icon name e.g. "ShoppingBag"
  color      text,       -- hex color e.g. "#6366f1"
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.categories IS 'Store/exhibition categories';

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 2.2  EXHIBITIONS
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.exhibitions (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  title       text        NOT NULL,
  description text,
  image_url   text,
  location    text,
  start_date  date,
  end_date    date,
  latitude    float8,
  longitude   float8,
  is_featured boolean     NOT NULL DEFAULT false,
  is_active   boolean     NOT NULL DEFAULT true,
  created_by  uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.exhibitions IS 'Exhibition events managed by admins';

CREATE OR REPLACE TRIGGER exhibitions_updated_at
  BEFORE UPDATE ON public.exhibitions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 2.3  STORES
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.stores (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text        NOT NULL,
  description    text,
  logo_url       text,
  category_id    uuid        REFERENCES public.categories(id) ON DELETE SET NULL,
  exhibition_id  uuid        REFERENCES public.exhibitions(id) ON DELETE SET NULL,
  floor          text,
  opening_time   time,
  closing_time   time,
  latitude       float8,
  longitude      float8,
  phone          text,
  email          text,
  website        text,
  is_active      boolean     NOT NULL DEFAULT true,
  created_by     uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  store_admin_id uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.stores IS 'Stores / booths within exhibitions';
COMMENT ON COLUMN public.stores.store_admin_id IS
  'UUID of the store_admin user assigned to manage this store (separate from creator)';

CREATE OR REPLACE TRIGGER stores_updated_at
  BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 2.4  ANNOUNCEMENTS
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.announcements (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  title      text        NOT NULL,
  message    text        NOT NULL,
  type       text        NOT NULL DEFAULT 'info',  -- 'info' | 'warning' | 'emergency'
  is_active  boolean     NOT NULL DEFAULT true,
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.announcements IS 'Broadcast announcements to visitors';

CREATE OR REPLACE TRIGGER announcements_updated_at
  BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 2.5  NAVIGATION NODES
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.navigation_nodes (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  label      text        NOT NULL,
  latitude   float8      NOT NULL,
  longitude  float8      NOT NULL,
  floor      text,
  type       text        NOT NULL DEFAULT 'path',  -- 'path'|'entrance'|'poi'|'store'|'emergency'
  store_id   uuid        REFERENCES public.stores(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.navigation_nodes IS 'Graph nodes for indoor navigation pathfinding';

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 2.6  NAVIGATION EDGES
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.navigation_edges (
  id               uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  from_node_id     uuid    NOT NULL REFERENCES public.navigation_nodes(id) ON DELETE CASCADE,
  to_node_id       uuid    NOT NULL REFERENCES public.navigation_nodes(id) ON DELETE CASCADE,
  distance         float8  NOT NULL DEFAULT 1,   -- weight in metres
  is_bidirectional boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (from_node_id, to_node_id)
);

COMMENT ON TABLE public.navigation_edges IS 'Graph edges connecting navigation nodes';


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§3  STORE MODULE EXTENSIONS
--     Store Images & Promotions
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 3.1  STORE IMAGES GALLERY
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.store_images (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id   uuid        NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  image_url  text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.store_images IS 'Image gallery for exhibitors/stores';

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 3.2  PROMOTIONS / OFFERS
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE TABLE IF NOT EXISTS public.promotions (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id      uuid        NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  title         text        NOT NULL,
  description   text,
  discount_code text,
  banner_url    text,
  start_date    date,
  end_date      date,
  is_active     boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.promotions IS 'Promotions and special offers run by exhibitors';

CREATE OR REPLACE TRIGGER promotions_updated_at
  BEFORE UPDATE ON public.promotions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 3.3  STORAGE BUCKET FOR STORE ASSETS
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
INSERT INTO storage.buckets (id, name, public)
VALUES ('store-assets', 'store-assets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Anyone can view store assets"    ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload store assets"  ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete store assets"  ON storage.objects;

CREATE POLICY "Anyone can view store assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'store-assets');

CREATE POLICY "Admins can upload store assets"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'store-assets'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.exhibition_members em
        WHERE em.user_id = auth.uid() AND em.status = 'active'
      )
    )
  );

CREATE POLICY "Admins can delete store assets"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'store-assets'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.exhibition_members em
        WHERE em.user_id = auth.uid() AND em.status = 'active'
      )
    )
  );


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§4  EXHIBITION MODULE EXTENSIONS
--     Exhibition Events / Schedules
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE TABLE IF NOT EXISTS public.exhibition_events (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  exhibition_id uuid        NOT NULL REFERENCES public.exhibitions(id) ON DELETE CASCADE,
  title         text        NOT NULL,
  description   text,
  location      text,       -- e.g. "Main Hall", "Stage B"
  speaker       text,       -- guest speaker / presenter
  start_time    timestamptz NOT NULL,
  end_time      timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.exhibition_events IS 'Program schedules and seminars within exhibitions';


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§5  ANALYTICS MODULE
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE TABLE IF NOT EXISTS public.analytics_events (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type  text        NOT NULL,  -- 'store_view' | 'route_calculation' | 'search_query'
  target_id   uuid,                  -- store_id or navigation_node_id
  target_name text        NOT NULL,  -- human-readable target name
  metadata    jsonb       DEFAULT '{}'::jsonb,
  user_id     uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.analytics_events IS
  'Logs visitor engagement events (booth views, navigations) for admin statistics';


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§6  ROW LEVEL SECURITY (all tables)
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

ALTER TABLE public.profiles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exhibitions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.navigation_nodes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.navigation_edges  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_images      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exhibition_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events  ENABLE ROW LEVEL SECURITY;

-- â”€â”€ PROFILES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Users can read their own profile"    ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile"  ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile"  ON public.profiles;
DROP POLICY IF EXISTS "Admins can read all profiles"        ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles"      ON public.profiles;
DROP POLICY IF EXISTS "Admins can delete profiles"          ON public.profiles;

CREATE POLICY "Users can read their own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins can read all profiles"
  ON public.profiles FOR SELECT USING (public.is_admin());

CREATE POLICY "Admins can update all profiles"
  ON public.profiles FOR UPDATE
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete profiles"
  ON public.profiles FOR DELETE USING (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE         ON public.profiles TO anon;

-- â”€â”€ VISITOR LOCATIONS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can insert their own location" ON public.visitor_locations;
DROP POLICY IF EXISTS "Anyone can insert location"           ON public.visitor_locations;
DROP POLICY IF EXISTS "Users can update their own location"  ON public.visitor_locations;
DROP POLICY IF EXISTS "Admins can read all locations"        ON public.visitor_locations;
DROP POLICY IF EXISTS "Admins can delete visitor locations"  ON public.visitor_locations;

CREATE POLICY "Anyone can insert location"
  ON public.visitor_locations FOR INSERT WITH CHECK (true);

CREATE POLICY "Users can update their own location"
  ON public.visitor_locations FOR UPDATE
  USING (
    (auth.uid() = user_id)
    OR (auth.uid() IS NULL)
    OR (user_id IS NULL)
  );

CREATE POLICY "Admins can read all locations"
  ON public.visitor_locations FOR SELECT USING (public.is_admin());

CREATE POLICY "Admins can delete visitor locations"
  ON public.visitor_locations FOR DELETE USING (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.visitor_locations TO authenticated;
GRANT SELECT, INSERT, UPDATE         ON public.visitor_locations TO anon;

-- â”€â”€ CATEGORIES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can read categories"    ON public.categories;
DROP POLICY IF EXISTS "Admins can manage categories"  ON public.categories;

CREATE POLICY "Anyone can read categories"
  ON public.categories FOR SELECT USING (true);

CREATE POLICY "Admins can manage categories"
  ON public.categories FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- â”€â”€ EXHIBITIONS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can read active exhibitions" ON public.exhibitions;
DROP POLICY IF EXISTS "Admins can read all exhibitions"    ON public.exhibitions;
DROP POLICY IF EXISTS "Admins can manage exhibitions"      ON public.exhibitions;

CREATE POLICY "Anyone can read active exhibitions"
  ON public.exhibitions FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can read all exhibitions"
  ON public.exhibitions FOR SELECT USING (public.is_admin());

CREATE POLICY "Admins can manage exhibitions"
  ON public.exhibitions FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- â”€â”€ STORES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can read active stores"        ON public.stores;
DROP POLICY IF EXISTS "Admins can read all stores"           ON public.stores;
DROP POLICY IF EXISTS "Admins can manage stores"             ON public.stores;
DROP POLICY IF EXISTS "Store admins can read owned stores"   ON public.stores;
DROP POLICY IF EXISTS "Store admins can update owned stores" ON public.stores;
DROP POLICY IF EXISTS "Store admins can view own stores"     ON public.stores;
DROP POLICY IF EXISTS "Store admins can update own stores"   ON public.stores;

CREATE POLICY "Anyone can read active stores"
  ON public.stores FOR SELECT USING (is_active = true OR auth.uid() = store_admin_id OR public.is_admin());

CREATE POLICY "Admins can manage stores"
  ON public.stores FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Store admins can update own stores"
  ON public.stores FOR UPDATE
  USING (auth.uid() = store_admin_id)
  WITH CHECK (auth.uid() = store_admin_id);

-- â”€â”€ ANNOUNCEMENTS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can read active announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admins can read all announcements"    ON public.announcements;
DROP POLICY IF EXISTS "Admins can manage announcements"      ON public.announcements;

CREATE POLICY "Anyone can read active announcements"
  ON public.announcements FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can read all announcements"
  ON public.announcements FOR SELECT USING (public.is_admin());

CREATE POLICY "Admins can manage announcements"
  ON public.announcements FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- â”€â”€ NAVIGATION NODES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can read navigation nodes"  ON public.navigation_nodes;
DROP POLICY IF EXISTS "Admins can manage navigation nodes" ON public.navigation_nodes;

CREATE POLICY "Anyone can read navigation nodes"
  ON public.navigation_nodes FOR SELECT USING (true);

CREATE POLICY "Admins can manage navigation nodes"
  ON public.navigation_nodes FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- â”€â”€ NAVIGATION EDGES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can read navigation edges"  ON public.navigation_edges;
DROP POLICY IF EXISTS "Admins can manage navigation edges" ON public.navigation_edges;

CREATE POLICY "Anyone can read navigation edges"
  ON public.navigation_edges FOR SELECT USING (true);

CREATE POLICY "Admins can manage navigation edges"
  ON public.navigation_edges FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- â”€â”€ STORE IMAGES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can view store images"                ON public.store_images;
DROP POLICY IF EXISTS "Admins can manage store images"              ON public.store_images;
DROP POLICY IF EXISTS "Store admins can manage owned store images"  ON public.store_images;
DROP POLICY IF EXISTS "Store admins can view own store images"      ON public.store_images;
DROP POLICY IF EXISTS "Store admins can manage own store images"    ON public.store_images;

CREATE POLICY "Anyone can view store images"
  ON public.store_images FOR SELECT USING (true);

CREATE POLICY "Admins can manage store images"
  ON public.store_images FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Store admins can manage own store images"
  ON public.store_images FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = store_id AND s.store_admin_id = auth.uid()
    )
  );

-- â”€â”€ PROMOTIONS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can view active promotions"        ON public.promotions;
DROP POLICY IF EXISTS "Admins can view all promotions"           ON public.promotions;
DROP POLICY IF EXISTS "Admins can manage promotions"             ON public.promotions;
DROP POLICY IF EXISTS "Store admins can manage owned promotions" ON public.promotions;
DROP POLICY IF EXISTS "Store admins can view own promotions"     ON public.promotions;
DROP POLICY IF EXISTS "Store admins can manage own promotions"   ON public.promotions;

CREATE POLICY "Anyone can view active promotions"
  ON public.promotions FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can manage promotions"
  ON public.promotions FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Store admins can manage own promotions"
  ON public.promotions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = store_id AND s.store_admin_id = auth.uid()
    )
  );

-- â”€â”€ EXHIBITION EVENTS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can view exhibition events"  ON public.exhibition_events;
DROP POLICY IF EXISTS "Admins can manage exhibition events" ON public.exhibition_events;

CREATE POLICY "Anyone can view exhibition events"
  ON public.exhibition_events FOR SELECT USING (true);

CREATE POLICY "Admins can manage exhibition events"
  ON public.exhibition_events FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- â”€â”€ ANALYTICS EVENTS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
DROP POLICY IF EXISTS "Anyone can insert analytics events" ON public.analytics_events;
DROP POLICY IF EXISTS "Admins can view analytics events"   ON public.analytics_events;

CREATE POLICY "Anyone can insert analytics events"
  ON public.analytics_events FOR INSERT WITH CHECK (true);

CREATE POLICY "Admins can view analytics events"
  ON public.analytics_events FOR SELECT USING (public.is_admin());


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§7  ADMIN RPC FUNCTIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 7.1  delete_user â€” hard-delete via RPC
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.delete_user(user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only administrators can delete users.';
  END IF;
  IF auth.uid() = user_id THEN
    RAISE EXCEPTION 'Conflict: You cannot delete your own account.';
  END IF;
  DELETE FROM auth.users WHERE id = user_id;
END;
$$;

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 7.2  create_new_user â€” admin creates user
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.create_new_user(
  username_or_email text,
  password_text     text,
  display_name_text text,
  phone_text        text,
  role_text         text
)
RETURNS uuid LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, auth, extensions AS $$
DECLARE
  new_user_id    uuid;
  formatted_email text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only administrators can create new users.';
  END IF;

  formatted_email := trim(username_or_email);
  IF position('@' IN formatted_email) = 0 THEN
    formatted_email := formatted_email || '@exnav.local';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE email = formatted_email) THEN
    RAISE EXCEPTION 'Conflict: The username or email is already taken.';
  END IF;

  IF length(password_text) < 6 THEN
    RAISE EXCEPTION 'Invalid: Password must be at least 6 characters.';
  END IF;

  new_user_id := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id, id, aud, role, email,
    encrypted_password, email_confirmed_at, recovery_sent_at,
    last_sign_in_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, email_change, email_change_token_new,
    recovery_token, is_super_admin
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    new_user_id, 'authenticated', 'authenticated', formatted_email,
    crypt(password_text, gen_salt('bf')), now(), NULL, NULL,
    '{"provider": "email", "providers": ["email"]}',
    jsonb_build_object('name', display_name_text, 'is_anonymous', false),
    now(), now(), '', '', '', '', false
  );

  UPDATE public.profiles
  SET role  = role_text,
      phone = NULLIF(trim(phone_text), '')
  WHERE id = new_user_id;

  RETURN new_user_id;
END;
$$;

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 7.3  update_user_email â€” admin changes email
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.update_user_email(user_id uuid, new_email text)
RETURNS void LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only administrators can update user emails.';
  END IF;
  IF position('@' IN new_email) = 0 THEN
    RAISE EXCEPTION 'Invalid: Email format is incorrect.';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE email = new_email AND id != user_id) THEN
    RAISE EXCEPTION 'Conflict: The username or email is already taken.';
  END IF;

  UPDATE auth.users
  SET email = new_email, email_confirmed_at = now(), updated_at = now()
  WHERE id = user_id;

  UPDATE public.profiles
  SET email = new_email, updated_at = now()
  WHERE id = user_id;
END;
$$;

-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- 7.4  update_user_password â€” admin changes password
-- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
CREATE OR REPLACE FUNCTION public.update_user_password(user_id uuid, new_password text)
RETURNS void LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, auth, extensions AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only administrators can update user passwords.';
  END IF;
  IF length(new_password) < 6 THEN
    RAISE EXCEPTION 'Invalid: Password must be at least 6 characters.';
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(new_password, gen_salt('bf')), updated_at = now()
  WHERE id = user_id;
END;
$$;

-- Grant RPC execution rights
GRANT EXECUTE ON FUNCTION public.delete_user(uuid)                           TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_new_user(text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_exhibition_staff_user(
  exhibition_id_arg uuid,
  username_or_email text,
  password_text     text,
  display_name_text text,
  phone_text        text DEFAULT '',
  permissions_arg   jsonb DEFAULT '["overview"]'::jsonb
)
RETURNS uuid LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, auth, extensions AS $$
DECLARE
  new_user_id     uuid;
  formatted_email text;
BEGIN
  IF NOT (public.is_admin() OR public.is_exhibition_admin(exhibition_id_arg)) THEN
    RAISE EXCEPTION 'Unauthorized: Only Administrators or Exhibition Admins of this exhibition can create staff accounts.';
  END IF;

  formatted_email := lower(trim(username_or_email));
  IF formatted_email = '' THEN
    RAISE EXCEPTION 'Invalid: Username or email is required.';
  END IF;
  IF position('@' IN formatted_email) = 0 THEN
    formatted_email := formatted_email || '@exnav.local';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE email = formatted_email) THEN
    RAISE EXCEPTION 'Conflict: The username or email is already taken.';
  END IF;

  IF length(password_text) < 6 THEN
    RAISE EXCEPTION 'Invalid: Password must be at least 6 characters.';
  END IF;

  IF trim(coalesce(display_name_text, '')) = '' THEN
    RAISE EXCEPTION 'Invalid: Full Name is required.';
  END IF;

  new_user_id := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id, id, aud, role, email,
    encrypted_password, email_confirmed_at, recovery_sent_at,
    last_sign_in_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, email_change, email_change_token_new,
    recovery_token, is_super_admin
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    new_user_id, 'authenticated', 'authenticated', formatted_email,
    crypt(password_text, gen_salt('bf')), now(), NULL, NULL,
    '{"provider": "email", "providers": ["email"]}',
    jsonb_build_object('name', trim(display_name_text), 'is_anonymous', false),
    now(), now(), '', '', '', '', false
  );

  INSERT INTO public.profiles (id, email, name, phone, role, is_anonymous)
  VALUES (
    new_user_id,
    formatted_email,
    trim(display_name_text),
    NULLIF(trim(coalesce(phone_text, '')), ''),
    'visitor',
    false
  )
  ON CONFLICT (id) DO UPDATE
  SET name = EXCLUDED.name,
      phone = EXCLUDED.phone,
      role = 'visitor',
      is_anonymous = false;

  INSERT INTO public.exhibition_members (exhibition_id, user_id, role, permissions, status)
  VALUES (
    exhibition_id_arg,
    new_user_id,
    'staff',
    coalesce(permissions_arg, '["overview"]'::jsonb),
    'active'
  )
  ON CONFLICT (exhibition_id, user_id) DO UPDATE
  SET role = 'staff',
      permissions = EXCLUDED.permissions,
      status = 'active';

  RETURN new_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_exhibition_staff_user(uuid, text, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_user_email(uuid, text)               TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_user_password(uuid, text)            TO authenticated;


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§8  REALTIME PUBLICATIONS
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

ALTER TABLE public.announcements     REPLICA IDENTITY FULL;
ALTER TABLE public.visitor_locations REPLICA IDENTITY FULL;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.visitor_locations;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§9  PERFORMANCE INDEXES
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- Profiles
CREATE INDEX IF NOT EXISTS idx_profiles_created_at_desc
  ON public.profiles (created_at DESC);

-- Visitor locations â€” foreign key & stale-row cleanup
CREATE INDEX IF NOT EXISTS idx_visitor_locations_user_id
  ON public.visitor_locations (user_id);

CREATE INDEX IF NOT EXISTS idx_visitor_locations_stale_cleanup
  ON public.visitor_locations (updated_at)
  WHERE user_id IS NULL;

-- Analytics
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_id
  ON public.analytics_events (user_id)
  WHERE user_id IS NOT NULL;

-- Exhibition / store creators (cascade delete optimisation)
CREATE INDEX IF NOT EXISTS idx_exhibitions_created_by
  ON public.exhibitions (created_by)
  WHERE created_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_stores_created_by
  ON public.stores (created_by)
  WHERE created_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_announcements_created_by
  ON public.announcements (created_by)
  WHERE created_by IS NOT NULL;


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§10  VISITOR SESSION HELPER FUNCTION
--      Kept for manual admin use only.
--      Visitor accounts are now PERMANENT â€” they are cached in
--      the browser (localStorage key: exnav_visitor_session)
--      and the same identity is restored on every return visit.
--      This function is NOT scheduled automatically.
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CREATE OR REPLACE FUNCTION public.delete_expired_anonymous_profiles()
RETURNS void
SECURITY DEFINER
SET search_path = public, auth
LANGUAGE plpgsql AS $$
BEGIN
  -- Deletes anonymous users older than 1 hour from auth.users
  -- (cascades to public.profiles and public.visitor_locations)
  DELETE FROM auth.users
  WHERE id IN (
    SELECT id FROM public.profiles
    WHERE is_anonymous = true
    AND created_at < (now() - INTERVAL '1 hour')
  );

  -- Also cleans up orphaned anonymous location rows
  DELETE FROM public.visitor_locations
  WHERE user_id IS NULL
  AND updated_at < (now() - INTERVAL '1 hour');
END;
$$;

COMMENT ON FUNCTION public.delete_expired_anonymous_profiles() IS
  'MANUAL USE ONLY â€” not scheduled automatically. '
  'Visitor sessions are now persisted via browser localStorage. '
  'Only run this if you need to hard-reset all stale guest accounts.';

GRANT EXECUTE ON FUNCTION public.delete_expired_anonymous_profiles() TO authenticated;

-- Disable any pg_cron job that was scheduling this function
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('delete-expired-anonymous-profiles')
      WHERE EXISTS (
        SELECT 1 FROM cron.job WHERE jobname = 'delete-expired-anonymous-profiles'
      );
    PERFORM cron.unschedule('cleanup-anonymous-users')
      WHERE EXISTS (
        SELECT 1 FROM cron.job WHERE jobname = 'cleanup-anonymous-users'
      );
  END IF;
END;
$$;


-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- Â§11  PROMOTE USER TO ADMIN (run manually, replace UUID)
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
-- UPDATE public.profiles SET role = 'admin' WHERE id = '<your-user-uuid>';


-- ============================================================
-- END OF SCHEMA
-- ============================================================


-- ============================================================
-- Exhibition Navigation System â€” App Settings Table
-- Stores global app configuration like 3D model calibration
-- Run this in Supabase SQL Editor (Settings > SQL Editor)
-- ============================================================

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.app_settings is 'Global system configurations accessible across all client browsers';

-- Enable RLS
alter table public.app_settings enable row level security;

-- Drop existing policies if re-running
drop policy if exists "Anyone can read app settings" on public.app_settings;
drop policy if exists "Admins can insert app settings" on public.app_settings;
drop policy if exists "Admins can update app settings" on public.app_settings;
drop policy if exists "Admins can upsert app settings" on public.app_settings;
drop policy if exists "Allow all app settings" on public.app_settings;

-- Public read & write policies for app settings
create policy "Anyone can read app settings"
  on public.app_settings for select
  using (true);

create policy "Allow all app settings"
  on public.app_settings for all
  using (true)
  with check (true);


-- ============================================================
-- Exhibitor Self-Service Portal â€” Scoped Analytics RLS
-- Allows assigned store_admin users to read analytics_events
-- ONLY for stores they own (stores.store_admin_id = auth.uid()).
-- ============================================================

drop policy if exists "Store admins can view own store analytics" on public.analytics_events;

create policy "Store admins can view own store analytics"
  on public.analytics_events for select
  using (
    exists (
      select 1 from public.stores s
      where s.id = analytics_events.target_id
        and s.store_admin_id = auth.uid()
    )
  );


-- ============================================================
-- §12  MULTI-EXHIBITION PLATFORM EXTENSION
--      Organizations, Venues, Exhibition Memberships & Isolation
-- ============================================================

CREATE TABLE IF NOT EXISTS public.organizations (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text        NOT NULL,
  slug        text        UNIQUE NOT NULL,
  description text,
  logo_url    text,
  created_by  uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE TRIGGER organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.organization_members (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id         uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role            text        NOT NULL DEFAULT 'exhibition_staff', -- 'org_admin' | 'exhibition_manager' | 'exhibition_staff'
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.venues (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        REFERENCES public.organizations(id) ON DELETE SET NULL,
  name            text        NOT NULL,
  location        text,
  description     text,
  latitude        float8      NOT NULL DEFAULT 6.535472,
  longitude       float8      NOT NULL DEFAULT 80.401000,
  radius_meters   integer     NOT NULL DEFAULT 150,
  google_maps_url text,
  buildings       jsonb       NOT NULL DEFAULT '[]'::jsonb,
  created_by      uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE TRIGGER venues_updated_at
  BEFORE UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.exhibitions
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS venue_id        uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS slug            text,
  ADD COLUMN IF NOT EXISTS status          text NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS opening_time    text,
  ADD COLUMN IF NOT EXISTS closing_time    text,
  ADD COLUMN IF NOT EXISTS contact_email   text,
  ADD COLUMN IF NOT EXISTS contact_phone   text,
  ADD COLUMN IF NOT EXISTS brand_color     text DEFAULT '#E9411B',
  ADD COLUMN IF NOT EXISTS selected_floors jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS selected_node_ids jsonb NOT NULL DEFAULT '[]'::jsonb;

UPDATE public.exhibitions
SET status = CASE WHEN is_active THEN 'published' ELSE 'draft' END
WHERE status IS NULL OR status NOT IN ('draft', 'published', 'active', 'completed', 'archived');

CREATE UNIQUE INDEX IF NOT EXISTS idx_exhibitions_slug_unique
  ON public.exhibitions (slug) WHERE slug IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.exhibition_members (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  exhibition_id uuid        NOT NULL REFERENCES public.exhibitions(id) ON DELETE CASCADE,
  user_id       uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role          text        NOT NULL DEFAULT 'staff', -- 'manager' | 'staff'
  permissions   jsonb       NOT NULL DEFAULT '["overview","exhibitors","schedule","announcements","map","visitors","analytics"]'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exhibition_id, user_id)
);

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE CASCADE;

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE CASCADE;

ALTER TABLE public.navigation_nodes
  ADD COLUMN IF NOT EXISTS venue_id      uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE SET NULL;

ALTER TABLE public.visitor_locations
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE SET NULL;

ALTER TABLE public.analytics_events
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_exhibitions_org_id ON public.exhibitions (organization_id);
CREATE INDEX IF NOT EXISTS idx_exhibitions_venue_id ON public.exhibitions (venue_id);
CREATE INDEX IF NOT EXISTS idx_stores_exhibition_id ON public.stores (exhibition_id);
CREATE INDEX IF NOT EXISTS idx_categories_exhibition_id ON public.categories (exhibition_id);
CREATE INDEX IF NOT EXISTS idx_announcements_exhibition_id ON public.announcements (exhibition_id);
CREATE INDEX IF NOT EXISTS idx_exhibition_events_exhibition_id ON public.exhibition_events (exhibition_id);
CREATE INDEX IF NOT EXISTS idx_nav_nodes_venue_id ON public.navigation_nodes (venue_id);
CREATE INDEX IF NOT EXISTS idx_nav_nodes_exhibition_id ON public.navigation_nodes (exhibition_id);
CREATE INDEX IF NOT EXISTS idx_visitor_locations_exhibition_id ON public.visitor_locations (exhibition_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_exhibition_id ON public.analytics_events (exhibition_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON public.organization_members (user_id);
CREATE INDEX IF NOT EXISTS idx_exhibition_members_user_id ON public.exhibition_members (user_id);

CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT public.is_admin() OR EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.role = 'org_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_organizer_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT public.is_admin()
    OR EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.exhibition_members WHERE user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.can_access_exhibition(p_exhibition_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT CASE
    WHEN public.is_admin() THEN true
    WHEN p_exhibition_id IS NULL THEN public.has_any_organizer_access()
    ELSE EXISTS (
      SELECT 1 FROM public.exhibitions e
      WHERE e.id = p_exhibition_id
        AND (
          e.created_by = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.organization_members om
            WHERE om.organization_id = e.organization_id
              AND om.user_id = auth.uid()
              AND om.role = 'org_admin'
          )
          OR EXISTS (
            SELECT 1 FROM public.exhibition_members em
            WHERE em.exhibition_id = e.id
              AND em.user_id = auth.uid()
          )
        )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_exhibition(p_exhibition_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT CASE
    WHEN public.is_admin() THEN true
    WHEN p_exhibition_id IS NULL THEN public.is_admin()
    ELSE EXISTS (
      SELECT 1 FROM public.exhibitions e
      WHERE e.id = p_exhibition_id
        AND (
          e.created_by = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.organization_members om
            WHERE om.organization_id = e.organization_id
              AND om.user_id = auth.uid()
              AND om.role = 'org_admin'
          )
          OR EXISTS (
            SELECT 1 FROM public.exhibition_members em
            WHERE em.exhibition_id = e.id
              AND em.user_id = auth.uid()
              AND em.role = 'manager'
          )
        )
    )
  END;
$$;

ALTER TABLE public.organizations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exhibition_members   ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can read their organizations" ON public.organizations;
DROP POLICY IF EXISTS "Admins can manage organizations" ON public.organizations;
CREATE POLICY "Members can read their organizations"
  ON public.organizations FOR SELECT
  USING (
    public.is_admin()
    OR created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = organizations.id AND om.user_id = auth.uid()
    )
  );
CREATE POLICY "Admins can manage organizations"
  ON public.organizations FOR ALL
  USING (public.is_org_admin(id) OR created_by = auth.uid())
  WITH CHECK (public.is_admin() OR auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Members can read org memberships" ON public.organization_members;
DROP POLICY IF EXISTS "Org admins can manage org memberships" ON public.organization_members;
CREATE POLICY "Members can read org memberships"
  ON public.organization_members FOR SELECT
  USING (user_id = auth.uid() OR public.is_org_admin(organization_id));
CREATE POLICY "Org admins can manage org memberships"
  ON public.organization_members FOR ALL
  USING (public.is_org_admin(organization_id))
  WITH CHECK (public.is_org_admin(organization_id));

DROP POLICY IF EXISTS "Anyone can read venues" ON public.venues;
DROP POLICY IF EXISTS "Organizers can manage venues" ON public.venues;
CREATE POLICY "Anyone can read venues"
  ON public.venues FOR SELECT USING (true);
CREATE POLICY "Organizers can manage venues"
  ON public.venues FOR ALL
  USING (public.has_any_organizer_access())
  WITH CHECK (public.has_any_organizer_access());

DROP POLICY IF EXISTS "Users can read own or managed exhibition memberships" ON public.exhibition_members;
DROP POLICY IF EXISTS "Managers can manage exhibition memberships" ON public.exhibition_members;
CREATE POLICY "Users can read own or managed exhibition memberships"
  ON public.exhibition_members FOR SELECT
  USING (user_id = auth.uid() OR public.can_manage_exhibition(exhibition_id));
CREATE POLICY "Managers can manage exhibition memberships"
  ON public.exhibition_members FOR ALL
  USING (public.can_manage_exhibition(exhibition_id))
  WITH CHECK (public.can_manage_exhibition(exhibition_id));

DROP POLICY IF EXISTS "Anyone can read active exhibitions" ON public.exhibitions;
DROP POLICY IF EXISTS "Admins can read all exhibitions" ON public.exhibitions;
DROP POLICY IF EXISTS "Admins can manage exhibitions" ON public.exhibitions;
DROP POLICY IF EXISTS "Organizers can read authorized exhibitions" ON public.exhibitions;
DROP POLICY IF EXISTS "Organizers can manage authorized exhibitions" ON public.exhibitions;

CREATE POLICY "Anyone can read active exhibitions"
  ON public.exhibitions FOR SELECT
  USING (status IN ('published', 'active') OR is_active = true);

CREATE POLICY "Organizers can read authorized exhibitions"
  ON public.exhibitions FOR SELECT
  USING (public.can_access_exhibition(id));

CREATE POLICY "Organizers can manage authorized exhibitions"
  ON public.exhibitions FOR ALL
  USING (public.can_manage_exhibition(id))
  WITH CHECK (public.has_any_organizer_access());

DROP POLICY IF EXISTS "Admins can manage categories" ON public.categories;
DROP POLICY IF EXISTS "Organizers can manage exhibition categories" ON public.categories;
CREATE POLICY "Organizers can manage exhibition categories"
  ON public.categories FOR ALL
  USING (public.can_access_exhibition(exhibition_id))
  WITH CHECK (public.can_access_exhibition(exhibition_id));

DROP POLICY IF EXISTS "Admins can manage announcements" ON public.announcements;
DROP POLICY IF EXISTS "Organizers can manage exhibition announcements" ON public.announcements;
CREATE POLICY "Organizers can manage exhibition announcements"
  ON public.announcements FOR ALL
  USING (public.can_access_exhibition(exhibition_id))
  WITH CHECK (public.can_access_exhibition(exhibition_id));

DROP POLICY IF EXISTS "Admins can manage stores" ON public.stores;
DROP POLICY IF EXISTS "Organizers can manage exhibition stores" ON public.stores;
CREATE POLICY "Organizers can manage exhibition stores"
  ON public.stores FOR ALL
  USING (public.can_access_exhibition(exhibition_id))
  WITH CHECK (public.can_access_exhibition(exhibition_id));

DROP POLICY IF EXISTS "Admins can manage exhibition events" ON public.exhibition_events;
DROP POLICY IF EXISTS "Organizers can manage exhibition schedules" ON public.exhibition_events;
CREATE POLICY "Organizers can manage exhibition schedules"
  ON public.exhibition_events FOR ALL
  USING (public.can_access_exhibition(exhibition_id))
  WITH CHECK (public.can_access_exhibition(exhibition_id));

DROP POLICY IF EXISTS "Admins can manage navigation nodes" ON public.navigation_nodes;
DROP POLICY IF EXISTS "Organizers can manage navigation nodes" ON public.navigation_nodes;
CREATE POLICY "Organizers can manage navigation nodes"
  ON public.navigation_nodes FOR ALL
  USING (public.can_access_exhibition(exhibition_id))
  WITH CHECK (public.can_access_exhibition(exhibition_id));

DROP POLICY IF EXISTS "Admins can read analytics events" ON public.analytics_events;
DROP POLICY IF EXISTS "Organizers can read exhibition analytics" ON public.analytics_events;
CREATE POLICY "Organizers can read exhibition analytics"
  ON public.analytics_events FOR SELECT
  USING (public.can_access_exhibition(exhibition_id));

DROP POLICY IF EXISTS "Admins can read all locations" ON public.visitor_locations;
DROP POLICY IF EXISTS "Organizers can read exhibition visitor locations" ON public.visitor_locations;
CREATE POLICY "Organizers can read exhibition visitor locations"
  ON public.visitor_locations FOR SELECT
  USING (public.can_access_exhibition(exhibition_id));

INSERT INTO public.organizations (name, slug, description)
SELECT 'ExFlow Organizer', 'exflow-organizer', 'Default organizer workspace'
WHERE NOT EXISTS (SELECT 1 FROM public.organizations);

INSERT INTO public.organization_members (organization_id, user_id, role)
SELECT o.id, p.id, 'org_admin'
FROM public.organizations o
CROSS JOIN public.profiles p
WHERE o.slug = 'exflow-organizer'
  AND p.role = 'admin'
ON CONFLICT (organization_id, user_id) DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organizations        TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.venues               TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exhibition_members   TO authenticated;
GRANT SELECT ON public.venues TO anon;


