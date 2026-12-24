# Universal Indoor Map Data Architecture — Migration Guide

## Migrations (Apply in Order)

1. `database/migrations/20261224_universal_indoor_mapping.sql`
   - Adds `venue_buildings`, `venue_floors`, `indoor_features`.
   - Adds nullable/defaulted indoor columns (`floor_id`, `x_meters`, `y_meters`, `is_accessible`, `is_blocked`, `transition_type`, `floor_penalty_meters`) to `navigation_nodes`, `navigation_edges`, and `stores`.
2. `database/migrations/20261224_universal_indoor_data_architecture.sql`
   - Adds `map_versions` (`draft` / `published` / `archived`), `floor_plan_assets`, and `floor_connectors` (explicit `from_floor_id` -> `to_floor_id` vertical connectors).
   - Tightens RLS via `public.can_manage_venue(target_venue_id)` so organization and exhibition ownership is enforced.
   - Provisions private bucket `floor-plan-originals` (`public = false`) for original uploaded floor-plan files using `organizations/{org_id}/venues/{venue_id}/buildings/{building_id}/floors/{floor_id}/...`.
   - Backfills a default `Main Building` + `Ground Floor` for existing venues and links legacy `navigation_nodes` with a `venue_id` to `floor_id` without modifying existing `latitude`/`longitude`.

## Manual Review Queue

Historical nodes that lack `venue_id` or `floor_id`, or have not yet been calibrated into `x_meters`/`y_meters`, are surfaced non-destructively in:

```sql
SELECT * FROM public.indoor_migration_manual_review;
```
