-- ============================================================================
-- ExFlow Simplified Role-Based Access Control Migration
-- Roles:
--   profiles.role:            'admin' | 'visitor'
--   organization_members:     'admin' | 'member'   (+ status)
--   exhibition_members:       'exhibition_admin' | 'staff' (+ permissions, status)
-- ============================================================================

-- 0. Ensure multi-exhibition base tables exist (safe & idempotent)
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

CREATE TABLE IF NOT EXISTS public.organization_members (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id         uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role            text        NOT NULL DEFAULT 'member',
  status          text        NOT NULL DEFAULT 'active',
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

CREATE TABLE IF NOT EXISTS public.exhibition_members (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  exhibition_id uuid        NOT NULL REFERENCES public.exhibitions(id) ON DELETE CASCADE,
  user_id       uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role          text        NOT NULL DEFAULT 'staff',
  permissions   jsonb       NOT NULL DEFAULT '["overview","exhibitors","schedule","announcements","map","visitors","analytics"]'::jsonb,
  status        text        NOT NULL DEFAULT 'active',
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exhibition_id, user_id)
);

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE CASCADE;

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE CASCADE;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE CASCADE;

ALTER TABLE public.exhibition_events
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE CASCADE;

ALTER TABLE public.navigation_nodes
  ADD COLUMN IF NOT EXISTS venue_id      uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE SET NULL;

ALTER TABLE public.visitor_locations
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE SET NULL;

ALTER TABLE public.analytics_events
  ADD COLUMN IF NOT EXISTS exhibition_id uuid REFERENCES public.exhibitions(id) ON DELETE SET NULL;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exhibition_members ENABLE ROW LEVEL SECURITY;

-- 1. Add status columns to organization_members and exhibition_members
ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';

ALTER TABLE public.exhibition_members
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';

-- 2. Migrate legacy organization_members roles safely
--    org_admin -> admin
--    exhibition_manager / exhibition_staff -> member (exhibition access moves to exhibition_members)
UPDATE public.organization_members
SET role = CASE
  WHEN role = 'org_admin' THEN 'admin'
  WHEN role IN ('exhibition_manager', 'exhibition_staff') THEN 'member'
  WHEN role IN ('admin', 'member') THEN role
  ELSE 'member'
END;

-- 3. Migrate legacy exhibition_members roles safely
--    manager -> staff with Manager Profile permissions
--    Preserve existing staff permissions
UPDATE public.exhibition_members
SET
  permissions = CASE
    WHEN role = 'manager' THEN
      '["overview","exhibitors","schedule","announcements","map","visitors","analytics","qr","settings"]'::jsonb
    ELSE permissions
  END,
  role = CASE
    WHEN role IN ('exhibition_admin', 'staff') THEN role
    ELSE 'staff'
  END;

-- 4. Migrate legacy store_admin profiles safely:
--    - If assigned in app_settings.exhibition_admin_assignments, create exhibition_admin membership
--    - Demote global profiles.role from 'store_admin' to 'visitor' (exhibitor ownership stays on stores.store_admin_id)
DO $$
DECLARE
  assign_json jsonb;
  uid_text text;
  ex_arr jsonb;
  ex_id_text text;
BEGIN
  SELECT value INTO assign_json
  FROM public.app_settings
  WHERE key = 'exhibition_admin_assignments'
  LIMIT 1;

  IF assign_json IS NOT NULL AND jsonb_typeof(assign_json) = 'object' THEN
    FOR uid_text, ex_arr IN SELECT * FROM jsonb_each(assign_json)
    LOOP
      IF jsonb_typeof(ex_arr) = 'array' THEN
        FOR ex_id_text IN SELECT jsonb_array_elements_text(ex_arr)
        LOOP
          INSERT INTO public.exhibition_members (exhibition_id, user_id, role, permissions, status)
          SELECT ex_id_text::uuid, uid_text::uuid, 'exhibition_admin',
            '["overview","exhibitors","schedule","announcements","map","visitors","analytics","qr","settings","team"]'::jsonb,
            'active'
          WHERE EXISTS (SELECT 1 FROM public.exhibitions e WHERE e.id = ex_id_text::uuid)
            AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = uid_text::uuid)
          ON CONFLICT (exhibition_id, user_id) DO UPDATE
            SET role = 'exhibition_admin', status = 'active';
        END LOOP;
      END IF;
    END LOOP;
  END IF;
END $$;

UPDATE public.profiles
SET role = 'visitor'
WHERE role = 'store_admin';

-- 5. Enforce clean role constraints
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check CHECK (role IN ('admin', 'visitor'));

ALTER TABLE public.organization_members
  DROP CONSTRAINT IF EXISTS organization_members_role_check;
ALTER TABLE public.organization_members
  ADD CONSTRAINT organization_members_role_check CHECK (role IN ('admin', 'member'));

ALTER TABLE public.exhibition_members
  DROP CONSTRAINT IF EXISTS exhibition_members_role_check;
ALTER TABLE public.exhibition_members
  ADD CONSTRAINT exhibition_members_role_check CHECK (role IN ('exhibition_admin', 'staff'));

-- 6. Prevent self-privilege escalation on profiles (non-admins cannot change role)
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only global Administrators can change account roles.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- 7. Non-recursive SECURITY DEFINER RBAC helper functions
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.is_admin() OR EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.role = 'admin'
      AND om.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_organizer_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.user_id = auth.uid() AND em.status = 'active'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_exhibition_admin(p_exhibition_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.is_admin() OR (
    p_exhibition_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.exhibition_id = p_exhibition_id
        AND em.user_id = auth.uid()
        AND em.role = 'exhibition_admin'
        AND em.status = 'active'
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.has_exhibition_permission(p_exhibition_id uuid, p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT CASE
    WHEN public.is_admin() THEN true
    WHEN p_exhibition_id IS NULL THEN false
    WHEN public.is_exhibition_admin(p_exhibition_id) THEN true
    ELSE EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.exhibition_id = p_exhibition_id
        AND em.user_id = auth.uid()
        AND em.status = 'active'
        AND (
          em.permissions ? p_permission
          OR (jsonb_typeof(em.permissions -> p_permission) = 'object')
        )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_access_exhibition(p_exhibition_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT CASE
    WHEN public.is_admin() THEN true
    WHEN p_exhibition_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.exhibition_members em
      WHERE em.exhibition_id = p_exhibition_id
        AND em.user_id = auth.uid()
        AND em.status = 'active'
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_exhibition(p_exhibition_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.is_exhibition_admin(p_exhibition_id);
$$;

-- 8. Updated RLS Policies (database-enforced isolation)
DROP POLICY IF EXISTS "Admins can manage organizations" ON public.organizations;
CREATE POLICY "Admins can manage organizations"
  ON public.organizations FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public can read venues" ON public.venues;
CREATE POLICY "Public can read venues"
  ON public.venues FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage venues" ON public.venues;
CREATE POLICY "Admins can manage venues"
  ON public.venues FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Org admins can manage org memberships" ON public.organization_members;
CREATE POLICY "Org admins can manage org memberships"
  ON public.organization_members FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users can read own or managed exhibition memberships" ON public.exhibition_members;
DROP POLICY IF EXISTS "Managers can manage exhibition memberships" ON public.exhibition_members;
CREATE POLICY "Users can read own or managed exhibition memberships"
  ON public.exhibition_members FOR SELECT
  USING (user_id = auth.uid() OR public.is_exhibition_admin(exhibition_id));

DROP POLICY IF EXISTS "Exhibition admins can manage staff memberships" ON public.exhibition_members;
CREATE POLICY "Exhibition admins can manage staff memberships"
  ON public.exhibition_members FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (public.is_exhibition_admin(exhibition_id) AND role = 'staff')
  );

DROP POLICY IF EXISTS "Exhibition admins can update staff memberships" ON public.exhibition_members;
CREATE POLICY "Exhibition admins can update staff memberships"
  ON public.exhibition_members FOR UPDATE
  USING (
    public.is_admin()
    OR (public.is_exhibition_admin(exhibition_id) AND role = 'staff' AND user_id <> auth.uid())
  )
  WITH CHECK (
    public.is_admin()
    OR (public.is_exhibition_admin(exhibition_id) AND role = 'staff')
  );

DROP POLICY IF EXISTS "Exhibition admins can remove staff memberships" ON public.exhibition_members;
CREATE POLICY "Exhibition admins can remove staff memberships"
  ON public.exhibition_members FOR DELETE
  USING (
    public.is_admin()
    OR (public.is_exhibition_admin(exhibition_id) AND role = 'staff' AND user_id <> auth.uid())
  );

DROP POLICY IF EXISTS "Organizers can manage authorized exhibitions" ON public.exhibitions;
CREATE POLICY "Organizers can manage authorized exhibitions"
  ON public.exhibitions FOR ALL
  USING (
    public.is_admin()
    OR public.is_exhibition_admin(id)
    OR public.has_exhibition_permission(id, 'settings')
  )
  WITH CHECK (public.is_admin() OR public.is_exhibition_admin(id));

DROP POLICY IF EXISTS "Organizers can manage exhibition categories" ON public.categories;
CREATE POLICY "Organizers can manage exhibition categories"
  ON public.categories FOR ALL
  USING (public.has_exhibition_permission(exhibition_id, 'exhibitors'))
  WITH CHECK (public.has_exhibition_permission(exhibition_id, 'exhibitors'));

DROP POLICY IF EXISTS "Organizers can manage exhibition announcements" ON public.announcements;
CREATE POLICY "Organizers can manage exhibition announcements"
  ON public.announcements FOR ALL
  USING (public.has_exhibition_permission(exhibition_id, 'announcements'))
  WITH CHECK (public.has_exhibition_permission(exhibition_id, 'announcements'));

DROP POLICY IF EXISTS "Organizers can manage exhibition stores" ON public.stores;
CREATE POLICY "Organizers can manage exhibition stores"
  ON public.stores FOR ALL
  USING (public.has_exhibition_permission(exhibition_id, 'exhibitors'))
  WITH CHECK (public.has_exhibition_permission(exhibition_id, 'exhibitors'));

DROP POLICY IF EXISTS "Organizers can manage exhibition schedules" ON public.exhibition_events;
CREATE POLICY "Organizers can manage exhibition schedules"
  ON public.exhibition_events FOR ALL
  USING (public.has_exhibition_permission(exhibition_id, 'schedule'))
  WITH CHECK (public.has_exhibition_permission(exhibition_id, 'schedule'));

DROP POLICY IF EXISTS "Organizers can manage navigation nodes" ON public.navigation_nodes;
CREATE POLICY "Organizers can manage navigation nodes"
  ON public.navigation_nodes FOR ALL
  USING (public.has_exhibition_permission(exhibition_id, 'map'))
  WITH CHECK (public.has_exhibition_permission(exhibition_id, 'map'));

DROP POLICY IF EXISTS "Organizers can read exhibition analytics" ON public.analytics_events;
CREATE POLICY "Organizers can read exhibition analytics"
  ON public.analytics_events FOR SELECT
  USING (public.has_exhibition_permission(exhibition_id, 'analytics'));

DROP POLICY IF EXISTS "Organizers can read exhibition visitor locations" ON public.visitor_locations;
CREATE POLICY "Organizers can read exhibition visitor locations"
  ON public.visitor_locations FOR SELECT
  USING (public.has_exhibition_permission(exhibition_id, 'visitors'));

NOTIFY pgrst, 'reload schema';
