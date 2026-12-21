---
name: exflow-multi-exhibition
description: >-
  Guides development of ExFlow's multi-exhibition architecture, exhibition-scoped
  data access, role-based permissions, and lifecycle management. Use when modifying
  exhibition contexts, visitor routes, Supabase queries, exhibition assignments, or
  data isolation.
---

# ExFlow Multi-Exhibition Architecture

## 1. Purpose and Activation Conditions

Activate this skill whenever you add or modify:
- Admin or visitor exhibition context providers (`ExhibitionContext`, `VisitorExhibitionContext`).
- Exhibition lifecycle statuses, public visibility filters, or slug/URL resolution.
- Role-based access control (`admin`, `store_admin` / Exhibition Administrator, `organization_members`, `exhibition_members`).
- Exhibition-scoped Supabase queries, RLS policies, or `schemaReady` pre-migration fallbacks.

---

## 2. Relevant Repository Files

| File | Responsibility |
| :--- | :--- |
| `src/lib/supabase.ts` | Supabase client (`isSupabaseConfigured`) and TypeScript models (`Exhibition`, `Venue`, `Organization`, `OrganizationMember`, `ExhibitionMember`, `ExhibitionStatus`, `ExhibitionPermission`). |
| `src/utils/exhibitionPermissions.ts` | Pure lifecycle & RBAC helpers (`getEffectiveExhibitionStatus`, `isExhibitionPubliclyVisible`, `isExhibitionUpcoming`, `isExhibitionArchived`, `canUserAccessExhibition`, `canUserManageExhibition`, `hasExhibitionPermission`, `EXHIBITION_STATUS_META`, `ALL_EXHIBITION_PERMISSIONS`). |
| `src/utils/exhibitionSlug.ts` | Canonical slug & public URL helpers (`slugifyExhibitionTitle`, `getExhibitionSlug`, `getExhibitionPublicPath` → `/exhibitions/:slug`, `getCanonicalExhibitionUrl`, `findExhibitionBySlugOrId`). |
| `src/services/exhibitionAssignmentService.ts` | Reads/writes `exhibition_admin_assignments` in `app_settings` and syncs `exhibition_members` when `schemaReady` is `true`. |
| `src/contexts/ExhibitionContext.tsx` | Admin-side `ExhibitionProvider` & `useExhibition()`: loads authorized exhibitions/venues, persists `exnav_selected_exhibition_id`, detects `schemaReady`, and enforces `isOrgAdmin` / `isExhibitionAdminOnly`. |
| `src/contexts/VisitorExhibitionContext.tsx` | Visitor-side `VisitorExhibitionProvider` & `useVisitorExhibition()`: resolves `:slug` from route params and loads the isolated `ExhibitionVisitorBundle`. |
| `src/services/visitorExhibitionService.ts` | Public queries (`fetchPublishedExhibitions`, `fetchPublishedExhibitionBySlug`, `fetchExhibitionBundle`, `scopeNodesForExhibition`). |
| `database/schema.sql` | Full PostgreSQL schema (§1–§11 base tables, §12 multi-exhibition tables & RLS functions `is_org_admin`, `has_any_organizer_access`, `can_access_exhibition`, `can_manage_exhibition`). |

---

## 3. Architecture and Implementation Rules

### Exhibition Lifecycle & Public Visibility
- Supported statuses: `'draft' | 'published' | 'active' | 'completed' | 'archived'`.
- Always determine status via `getEffectiveExhibitionStatus(ex)` (falls back to `ex.is_active ? 'published' : 'draft'` when `status` is unset).
- Visitors must **only** see exhibitions where `isExhibitionPubliclyVisible(ex)` is `true` (`'published'` or `'active'`). `draft`, `completed`, and `archived` exhibitions must never appear in public discovery or `/exhibitions/:slug`.
- Archived exhibitions are hidden from the default `Current` view on `OrganizerDashboardPage` (`statusFilter === 'default'`), but remain accessible under `All` / `Archived` and retain historical analytics.

### Role Model & Data Isolation
- **Organization Administrator** (`profiles.role === 'admin'` or `organization_members.role === 'org_admin'`): manages all exhibitions in their organization, creates exhibitions/venues, and assigns team members.
- **Exhibition Administrator** (`profiles.role === 'store_admin'` in DB, labeled `"Exhibition Administrator"` in UI, or `exhibition_members.role === 'manager'` without `isOrgAdmin`): assigned to a specific exhibition via `exhibitionAssignmentService.ts`; `ExhibitionContext` filters `exhibitions` to only their assigned exhibition(s) and auto-selects it.
- **Exhibition Staff** (`exhibition_members.role === 'staff'`): gated by `hasPermission(permission)` on `ExhibitionWorkspaceGuard` and `AdminLayout`.
- **Never** rely solely on frontend filtering for security—every exhibition-specific table (`stores`, `exhibition_events`, `categories`, `announcements`, `visitor_locations`, `analytics_events`) must also filter by `exhibition_id` in queries and be enforced by Supabase RLS (`can_access_exhibition` / `can_manage_exhibition`).

### `schemaReady` Pre-Migration Compatibility
- `ExhibitionContext` checks whether §12 tables (`organizations`, `venues`, `exhibition_members`) exist in PostgREST (`missingTable = Boolean(orgRes.error || venueRes.error || exMemRes.error)`, catching `PGRST205` 404s and `42P01`).
- When `schemaReady === false`, omit §12-only columns (`organization_id`, `venue_id`, `status`, `slug`, `brand_color`, `opening_time`, `closing_time`, `contact_email`, `contact_phone`, `selected_floors`) from `exhibitions` writes and omit `exhibition_id` filters/inserts on `categories`, `announcements`, `visitor_locations`, and `analytics_events`.
- Keep `exhibition_admin_assignments` in `app_settings` synchronized alongside `exhibition_members` so Exhibition Administrator assignments work both before and after running §12 in Supabase.

### Venue Reuse Without Content Mixing
- Physical infrastructure (`venues`, shared `navigation_nodes` with `venue_id` and `exhibition_id = null`) is shared across exhibitions.
- Exhibition-specific content (`stores`, `exhibition_events`, exhibition `categories`, exhibition `announcements`, `exhibition_id`-scoped `navigation_nodes`) must always reference `exhibition_id` and never leak across exhibitions sharing a venue.

---

## 4. Step-by-Step Development Workflow

1. **Inspect existing types & schema**: Check `src/lib/supabase.ts` and `database/schema.sql` before adding fields or queries.
2. **Scope queries cleanly**:
   - Admin pages: read `selectedExhibitionId` and `schemaReady` from `useExhibition()`; filter `SELECT` queries and attach `exhibition_id` on `INSERT`/`UPDATE`.
   - Visitor pages: consume `useVisitorExhibition()` or `visitorExhibitionService.ts` rather than querying all exhibitions' stores/events globally.
3. **Update permissions & slugs via utilities**: Use `exhibitionPermissions.ts` and `exhibitionSlug.ts` instead of duplicating status or slug logic inline.
4. **Update `database/schema.sql` if schema changes**: Document any new columns/policies in `database/schema.sql` §12 and preserve `schemaReady` fallbacks until verified on Supabase.

---

## 5. Common Mistakes and Prohibited Changes

- **Do not** hardcode exhibition IDs, venue IDs, organization IDs, or user UUIDs.
- **Do not** bypass RLS or rely only on hiding UI tabs for access control.
- **Do not** expose `draft`, `completed`, or `archived` exhibitions in public visitor queries.
- **Do not** duplicate entire `venues` rows when creating an exhibition that reuses an existing venue—reference `venue_id` and `selected_floors`.
- **Do not** assume §12 tables/columns are already migrated on a target Supabase instance without checking `schemaReady` or running `list_tables`.

---

## 6. Testing and Verification Requirements

- Run `npm test` and verify `src/utils/__tests__/exhibitionPermissions.test.ts`, `src/utils/__tests__/exhibitionSlug.test.ts`, and `src/services/__tests__/visitorExhibitionService.test.ts` pass.
- Add unit tests for any new permission, status transition, slug resolution, or scoping helper.
- Run `npm run lint` and `npm run build` after changes.

---

## 7. Definition of Done

- All exhibition-scoped queries filter by `exhibition_id` and respect `schemaReady`.
- Public routes only expose `published` / `active` exhibitions and never leak data across exhibitions sharing a venue.
- Role restrictions work in both `ExhibitionContext` / `ProtectedRoute` and `database/schema.sql` RLS policies.
- `npm run lint`, `npm run build`, and `npm test` pass with zero errors.
