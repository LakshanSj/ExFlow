---
name: exflow-visitor-ui
description: >-
  Guides development of ExFlow's visitor-facing interface, warm-paper editorial
  design system, exhibition discovery, and exhibition-scoped pages. Use when
  modifying visitor layouts, home pages, navigation, maps, events, exhibitors,
  booths, facilities, or visitor interactions.
---

# ExFlow Visitor UI & Editorial Design System

## 1. Purpose and Activation Conditions

Activate this skill when modifying:
- The visitor-facing entrypoint (`src/App.tsx`), `VisitorShell`, `VisitorBottomNav`, or `SplashScreen`.
- The multi-exhibition discovery home page (`src/pages/HomePage.tsx`).
- Exhibition-scoped visitor pages under `src/pages/exhibition/` and `ExhibitionVisitorLayout.tsx`.
- Shared visitor UI primitives (`src/components/ui/`), `design-tokens.css`, or `visitor-theme.css`.

---

## 2. Relevant Repository Files

| File | Responsibility |
| :--- | :--- |
| `src/App.tsx` | Visitor `BrowserRouter` routes: `/`, `/exhibitions/:slug/*`, `/e/:slug/*`, `/exhibitions`, `/map`, `/search`, `/stores`, `/stores/:id`, `/exhibitor`, `/profile`, `/login`, `/register`. (`/map3d` redirects to `/map`). |
| `src/styles/design-tokens.css` | Editorial CSS custom properties (`--exnav-bg`, `--exnav-surface`, `--exnav-ink`, `--exnav-accent`, `--exnav-teal`, `--exnav-border`). |
| `src/styles/visitor-theme.css` | `.visitor-shell`, `.visitor-container` (`max-width: 1120px`), `.exnav-skeleton`, focus-visible & reduced-motion rules. |
| `src/components/SplashScreen.tsx` & `.css` | Warm-paper architectural opening splash screen with 2D floor plan SVG, `ENTER` action, and session persistence. |
| `src/components/layout/VisitorShell.tsx` | Shared visitor top bar (desktop) + `VisitorBottomNav` (mobile/tablet). |
| `src/components/layout/VisitorBottomNav.tsx` | Mobile bottom navigation (`Discover`, `Shows`, `Map`, `Saved`, `Profile`/`Sign In`). |
| `src/components/layout/ExhibitionVisitorLayout.tsx` | Persistent exhibition context header, `All Exhibitions` back link, Share/QR modal, and 7-tab exhibition sub-navigation. |
| `src/components/ui/` | Reusable primitives: `Button`, `Card`, `Chip`, `SearchInput` (`onChange` receives native `ChangeEvent<HTMLInputElement>`), `Skeleton`, `EmptyState` (`actionLabel`, `onAction`), `ErrorState`, `OfflineNotice` (`isOffline`, `lastSyncedAt`, `onSync`). |
| `src/pages/HomePage.tsx` | Multi-exhibition discovery page (`fetchPublishedExhibitions`, search, timing/venue filters, exhibition cards). |
| `src/pages/exhibition/` | `ExhibitionHomePage`, `ExhibitionEventsPage`, `ExhibitionExhibitorsPage`, `ExhibitionBoothsPage`, `ExhibitionMapPage`, `ExhibitionFacilitiesPage`, `ExhibitionAnnouncementsPage`. |

---

## 3. Architecture and Implementation Rules

### Warm-Paper Editorial Design System
- Preserve the existing palette:
  - Canvas: `#F4F3EE` / `#F5F4F0`
  - Surface / Cards: `#FFFFFF`
  - Primary Ink & Borders: `#111111` (crisp `1px` borders, subtle offset black shadows like `3px 3px 0 0 #111111` / `5px 5px 0 0 #111111`)
  - Accent: `#E9411B` / `#E83E18`
  - Secondary Accent: `#0F9D92`
  - Muted Text & Subtle Borders: `#57534E` / `#666666`, `#D6D3CB` / `#EAE7E0`
- **Do not** reintroduce dark-navy glassmorphism, neon cyan/purple gradients, or `INVEX 2026` / `Powered By` partner branding in visitor screens.

### Discovery vs. Exhibition-Scoped Separation
- `HomePage.tsx` (`/`) is strictly for **Exhibition Discovery**: show published exhibition cards (`cover`, `title`, `venue/location`, `dates`, `status`, `description`, `Explore Exhibition` CTA). Do not dump all exhibitors, booths, and events onto `/`.
- Once a visitor enters `/exhibitions/:slug` (or `/e/:slug`), `VisitorExhibitionProvider` + `ExhibitionVisitorLayout` maintain the exhibition context across all sub-routes (`events`, `exhibitors`, `booths`, `map`, `facilities`, `announcements`) without requiring re-selection.
- Deep links to map destinations from exhibition pages must stay inside the exhibition context (`${basePath}/map?to=${store.id}` or `${basePath}/map?toNode=${node.id}`).

### UI Component Contracts
- Reuse `src/components/ui/` primitives (`SearchInput`, `Chip`, `EmptyState`, `ErrorState`, `OfflineNotice`, `Skeleton`) with their exact prop signatures.
- Keep responsive layouts free of horizontal overflow on mobile (`320px+`) and preserve `VisitorBottomNav` clearance (`padding-bottom` on `.visitor-shell`).

---

## 4. Step-by-Step Development Workflow

1. **Inspect existing visitor components** in `src/components/ui/` and `src/pages/exhibition/` before creating new UI.
2. **Consume `useVisitorExhibition()`** inside any `/exhibitions/:slug/*` page so data, `basePath`, `loading`, and `error` stay synchronized.
3. **Follow the editorial tokens** in `design-tokens.css` and `visitor-theme.css`.
4. **Verify QR & deep-link flows**: Ensure `getCanonicalExhibitionUrl(exhibition)` and `?to=` / `?toNode=` parameters resolve cleanly.

---

## 5. Common Mistakes and Prohibited Changes

- **Do not** pass `action` instead of `actionLabel` + `onAction` to `EmptyState`.
- **Do not** treat `SearchInput`'s `onChange` as `(value: string)`—it receives `React.ChangeEvent<HTMLInputElement>`.
- **Do not** pass `status` or `onRetry` to `OfflineNotice`—use `isOffline` and `onSync`.
- **Do not** hardcode exhibition names, dates, or sample stalls in visitor pages.
- **Do not** break `/e/:slug/*` backwards-compatible routes in `src/App.tsx`.

---

## 6. Testing and Verification Requirements

- Run `npm run lint` and `npm run build` to catch TypeScript prop mismatches and style issues.
- Run `npm test` to verify slug, event parsing (`parseEventDescription`), and block parsing (`parseBlockAndFloor`) utilities.
- Visually inspect `/` and `/exhibitions/:slug/*` on both desktop and mobile viewports when changing layouts.

---

## 7. Definition of Done

- Visitor pages match the warm-paper editorial theme and reuse `VisitorShell` / `ExhibitionVisitorLayout` / `src/components/ui/`.
- Discovery (`/`) shows only published exhibitions; exhibition sub-pages show only the selected exhibition's data.
- `npm run lint`, `npm run build`, and `npm test` pass with zero errors.
