---
name: exflow-verification
description: >-
  Guides verification of ExFlow changes through linting, TypeScript compilation,
  production builds, automated tests, and browser-based QA. Use when implementing
  features, fixing bugs, changing database interactions, or preparing changes
  for deployment.
---

# ExFlow Verification & QA

## 1. Purpose and Activation Conditions

Activate this skill whenever you:
- Complete a feature, bug fix, UI update, or database/RLS change in ExFlow.
- Prepare changes for deployment to Vercel / Supabase.
- Need to verify multi-exhibition isolation, role-based access, or responsive layouts.

---

## 2. Relevant Repository Files

| File / Path | Responsibility |
| :--- | :--- |
| `package.json` | Defines verified scripts (`dev`, `build`, `lint`, `preview`, `test`, `test:watch`) and dependencies (React 19, TypeScript ~6.0, Vite 8, React Router 7, Supabase JS 2, Leaflet, MapLibre GL, Three.js, Vitest 5, oxlint). |
| `src/utils/__tests__/` | Unit tests: `exhibitionPermissions.test.ts`, `exhibitionSlug.test.ts`, `dijkstra.test.ts`, `blocks.test.ts`, `headingUp.test.ts`, `qrCodeGenerator.test.ts`, `events.test.ts`, `geometry.test.ts`, `kmlParser.test.ts`. |
| `src/services/__tests__/` | Service tests: `visitorExhibitionService.test.ts`, `offlineStore.test.ts`. |
| `src/config/__tests__/` | Config tests: `venueConfig.test.ts`. |
| `database/schema.sql` | Authoritative SQL schema and §12 RLS definitions to verify against Supabase. |
| `vercel.json` | SPA rewrite configuration for Vercel deployment. |

---

## 3. Architecture and Implementation Rules

- **Never** claim a command, build, or test passed unless you actually ran it after your final edit and observed all reported checks pass.
- **Never** modify unrelated application code solely to silence a pre-existing warning or unrelated failure; report pre-existing issues separately from newly introduced failures.
- **Never** assume a database migration (§12 in `database/schema.sql`) has been applied to the connected Supabase project—verify via `list_tables` or `schemaReady` behavior.
- **Never** invent credentials or auth bypasses; use only existing configured test accounts when running local browser QA.

---

## 4. Step-by-Step Verification Workflow

### Automated Checks (Run After Final Edit)
```bash
npm run lint
npm run build
npm test
```
1. `npm run lint` (`oxlint`): Must exit with `0` errors. Note any warnings separately.
2. `npm run build` (`tsc -b && vite build`): Must complete with `0` TypeScript or Vite bundling errors.
3. `npm test` (`vitest run`): All test files and assertions must pass without skipped assertions.

### Database & RLS Verification (When Touching Schema/Queries)
- Confirm whether §12 tables (`organizations`, `organization_members`, `venues`, `exhibition_members`) exist on the target Supabase project.
- Verify both `schemaReady === true` and `schemaReady === false` paths work without `400` Bad Request errors on missing columns.
- Verify RLS policies in `database/schema.sql` isolate exhibitions and restrict `draft`/`completed`/`archived` exhibitions from public queries.

### Browser QA Checklist (Local Dev Server)
Start Vite locally (`npm run dev -- --port 5174 --strictPort`, outside sandbox on Windows if Chrome needs localhost access) and verify:

1. **Visitor Multi-Exhibition Flow**:
   - `/` (Discovery): Displays only `published` / `active` exhibitions; search and status/venue filters work; draft/archived exhibitions are hidden.
   - `/exhibitions/:slug`: Dedicated exhibition home loads cover, dates, venue, announcements, exhibitors, and events for that exhibition only.
   - `/exhibitions/:slug/events`, `/exhibitors`, `/booths`, `/facilities`, `/announcements`: All operate within the selected exhibition context without mixing content from other exhibitions.
   - `/exhibitions/:slug/map` & `?to=<storeId>`: Interactive Leaflet map loads scoped booths/nodes and calculates directions.
   - Share / QR modal generates the canonical `/exhibitions/:slug` URL and QR image.
2. **Admin Portal Flow** (using local test admin `test@example.com` when available in your environment):
   - `/admin/login`: Sign in succeeds and routes `admin` to `/admin/dashboard` (Organizer Hub).
   - `/admin/dashboard`: Displays aggregate KPIs, search/status/sort controls, and exhibition cards.
   - `/admin/create`: 4-step wizard creates/saves draft and publishes an exhibition with QR output.
   - Sidebar Exhibition Selector: Switching exhibitions updates all exhibition-scoped tabs (`Dashboard`, `Details`, `Schedule`, `Stores`, `Categories`, `Facilities`, `Announcements`, `Visitors`, `QR`, `Analytics`, `Settings`).
   - `/admin/users`: `Exhibition Administrator` role requires selecting a specific exhibition; logging in as an Exhibition Administrator restricts access to only the assigned exhibition.
3. **Responsive & Console Check**:
   - Check desktop and mobile viewports (`375px` width) for horizontal overflow, clipped headers, or unstyled form inputs.
   - Confirm zero uncaught runtime JS errors in the browser console.

---

## 5. Common Mistakes and Prohibited Changes

- **Do not** report mocked or filtered test runs as full suite passes.
- **Do not** hardcode credentials or commit `.env` secrets.
- **Do not** edit production app files during a documentation-only task.

---

## 6. Testing and Verification Requirements

- Every new utility, permission rule, slug helper, or scoping function must have corresponding Vitest unit tests.
- Re-run `npm run lint`, `npm run build`, and `npm test` after any code fix discovered during QA.

---

## 7. Definition of Done

- `npm run lint` (`0` errors), `npm run build`, and `npm test` all pass after the final edit.
- Affected visitor, admin, map, and role-isolation workflows are verified in the browser (or exact scope of what was/wasn't tested is explicitly reported).
