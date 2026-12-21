---
name: exflow-admin-portal
description: >-
  Guides development of ExFlow's organizer and exhibition administration
  interfaces, role management, exhibition creation, and admin design system.
  Use when modifying admin layouts, dashboards, exhibition management, team
  permissions, forms, or administration workflows.
---

# ExFlow Admin Portal

## 1. Purpose and Activation Conditions

Activate this skill when modifying:
- `src/AdminApp.tsx`, `src/components/admin/AdminLayout.tsx`, or `src/components/admin/ExhibitionWorkspaceGuard.tsx`.
- Organization-level pages: `OrganizerDashboardPage.tsx`, `CreateExhibitionPage.tsx`, `AdminVenuesPage.tsx`, `AdminUsersPage.tsx`.
- Exhibition-scoped admin pages under `src/pages/admin/` and `src/components/admin/`.
- Admin theme styles (`src/styles/admin-theme.css`) or login routing for admin roles (`src/pages/LoginPage.tsx`).

---

## 2. Relevant Repository Files

| File | Responsibility |
| :--- | :--- |
| `src/AdminApp.tsx` | Admin `BrowserRouter` (`basename="/admin"`), `ProtectedRoute` (`allowedRoles={['admin', 'store_admin']}`, `allowOrganizerAccess`), and `OrganizerOnlyRoute` guard. |
| `src/components/admin/AdminLayout.tsx` | Dark sidebar with persistent Active/Assigned Exhibition selector, collapsible nav groups, topbar breadcrumbs, and role-filtered navigation. |
| `src/components/admin/ExhibitionWorkspaceGuard.tsx` | Enforces an active `selectedExhibition` and `hasPermission(permission)` before rendering exhibition-scoped pages. |
| `src/pages/admin/OrganizerDashboardPage.tsx` | `/admin/dashboard` — Organization-level hub with KPIs (`Total`, `Active Now`, `Upcoming`, `Completed`, `Total Visitors`), search, status/sort filters, exhibition cards, and activity feed. |
| `src/pages/admin/CreateExhibitionPage.tsx` | `/admin/create` & `/admin/create/:id` — 4-step wizard (`Basic Information` → `Venue Selection` → `Configuration` → `Review & Publish`) with draft save/resume and QR generation. |
| `src/pages/admin/AdminVenuesPage.tsx` | `/admin/venues` — CRUD for reusable `venues` (location, coordinates, radius, buildings & floors). |
| `src/pages/admin/ExhibitionWorkspacePage.tsx` | Handles `/admin/exhibition/details`, `/admin/exhibition/schedule`, and `/admin/exhibition/settings` (lifecycle status + active floors). |
| `src/pages/admin/AdminDashboardPage.tsx` | `/admin/exhibition/dashboard` — Selected exhibition KPIs, popular destinations, gate/premises/counter settings (`VenueSettingsPanel`). |
| `src/pages/admin/AdminUsersPage.tsx` | `/admin/users` — System staff accounts (`Administrator` vs `Exhibition Administrator` [`store_admin`]) + required exhibition assignment on create/edit. |
| `src/components/admin/ExhibitionTeamPanel.tsx` | Per-exhibition `exhibition_members` assignment (`manager` / `staff` + granular `permissions`). |
| `src/components/admin/AdminModal.tsx` & `ConfirmDialog.tsx` | Modal & destructive confirmation dialogs (`AdminModal` is conditionally rendered—no `isOpen` prop; `ConfirmDialog` uses `open`). |
| `src/components/admin/StatCard.tsx` | KPI card (`icon` is a `ReactNode`, plus `iconBg` and `hint`). |
| `src/styles/admin-theme.css` | Admin CSS system (`.admin-layout`, `.admin-input`, `.admin-label`, `.form-input`, `.form-label`, `.admin-card`, `.btn-xs`, `.btn-sm`, `.badge-info`). |

---

## 3. Architecture and Implementation Rules

### Organization Hub vs. Exhibition Workspace
- **Organization-Level Routes** (Organization Admins only, wrapped in `OrganizerOnlyRoute`):
  - `/admin/dashboard` (`OrganizerDashboardPage`): must summarize all exhibitions—never auto-open a single exhibition's details.
  - `/admin/create` & `/admin/create/:id` (`CreateExhibitionPage`)
  - `/admin/venues` (`AdminVenuesPage`)
  - `/admin/users` (`AdminUsersPage`)
  - `/admin/onboarding` (`AdminOnboardingPage`)
- **Exhibition-Scoped Routes** (wrapped in `ExhibitionWorkspaceGuard` where applicable):
  - Overview: `/admin/exhibition/dashboard`, `/admin/exhibition/details`, `/admin/exhibition/schedule`
  - Event Management: `/admin/stores`, `/admin/categories`, `/admin/facilities`, `/admin/announcements`
  - Venue & Navigation: `/admin/blocks`, `/admin/nodes`
  - Visitor Operations: `/admin/visitors`, `/admin/emergency`
  - Distribution & Analytics: `/admin/qr`, `/admin/analytics`
  - Settings: `/admin/exhibition/settings`

### Role Enforcement (`Administrator` vs `Exhibition Administrator`)
- Database `profiles.role = 'store_admin'` is presented in Team & Roles as **`Exhibition Administrator`**.
- When creating or editing an `Exhibition Administrator`, an assigned exhibition **must** be selected and persisted via `assignExhibitionAdministrator(userId, exhibitionId, schemaReady)`.
- On `/admin/login`, `LoginPage.tsx` routes `admin` → `/dashboard` and `store_admin` → `/exhibition/dashboard`.
- In `AdminLayout` and `AdminApp`: when `isExhibitionAdminOnly` is `true`, hide the Organizer Hub nav group and `/users`, lock the sidebar exhibition selector to assigned exhibition(s), and redirect organizer-only routes to `/exhibition/dashboard`.
- In `AdminStoresPage.tsx`, when `selectedExhibitionId` is set inside `/admin`, filter stores by `exhibition_id` rather than `store_admin_id`.

### Admin UI & Component Contracts
- Always use `.admin-input` / `.form-input` and `.admin-label` / `.form-label` inside `.admin-layout` or `.modal-dialog` so inputs and labels align vertically with `1px` borders.
- Conditionally render `<AdminModal title="..." onClose={...}>` (`{isOpen && <AdminModal ... />}`); pass `open={...}` to `<ConfirmDialog>`.
- Pass JSX elements (`icon={<Layers size={18} />}`) and `hint` / `iconBg` to `<StatCard>`, not component references.

---

## 4. Step-by-Step Development Workflow

1. **Determine scope**: Decide whether the feature belongs in the Organization Hub or inside a selected Exhibition Workspace.
2. **Wrap exhibition pages**: Use `<ExhibitionWorkspaceGuard permission="...">` and read `selectedExhibitionId` / `schemaReady` from `useExhibition()`.
3. **Reuse shared admin primitives**: Use `AdminPageHeader`, `StatCard`, `AdminTable`, `AdminModal`, `ConfirmDialog`, and `admin-theme.css` classes.
4. **Update `AdminLayout.tsx` & `AdminApp.tsx` together** if adding a route or permission-gated nav item.

---

## 5. Common Mistakes and Prohibited Changes

- **Do not** pass `isOpen` to `AdminModal` or `isOpen` to `ConfirmDialog` (`ConfirmDialog` expects `open`).
- **Do not** pass component functions (`icon={Layers}`) or `subtitle` to `StatCard`.
- **Do not** rename the underlying DB role `'store_admin'` to a new unmigrated value without updating Supabase constraints, RPCs (`create_new_user`), and RLS policies (`is_store_admin()`).
- **Do not** allow `Exhibition Administrator` (`isExhibitionAdminOnly`) users to access `/admin/dashboard`, `/admin/create`, `/admin/venues`, or `/admin/users`.

---

## 6. Testing and Verification Requirements

- Run `npm run lint` and `npm run build` after every admin UI or route edit.
- Verify in Chrome using `test@example.com` (and an `Exhibition Administrator` account if testing role isolation) that forms, modals, sidebar switching, and workspace guards work without console errors.

---

## 7. Definition of Done

- Admin pages follow `admin-theme.css`, respect `selectedExhibitionId` and `schemaReady`, and enforce `isOrgAdmin` / `isExhibitionAdminOnly` / `hasPermission` guards.
- `npm run lint`, `npm run build`, and `npm test` pass cleanly.
