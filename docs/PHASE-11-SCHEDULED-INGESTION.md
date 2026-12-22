# Phase 11 — bounded scheduled data ingestion

## What this phase adds
- Admin-managed StatsBomb Open Data competition/season targets.
- Daily Dublin-local 02:00 ingestion, selecting one active target per run and importing one bounded page (1–10 matches; default 5).
- Rotating page offsets, wrapping at the end of the published match list.
- Import logs and source-health success/failure counters.
- Existing manual StatsBomb discovery/import endpoints remain available.
- No fixture or match source is scraped beyond StatsBomb's published Open Data catalogue.

## Configure targets
Use the authenticated API with the Worker secret `INGESTION_TOKEN`:
- `GET /api/admin/ingestion-targets` lists configured targets.
- `POST /api/admin/ingestion-targets` with JSON `{"competition_id":<id>,"season_id":<id>,"page_size":5,"active":true}` creates or updates a target.
- Discover published competition/season IDs with `GET /api/admin/ingest/discover`.

Only one target page is imported per daily slot to keep external requests bounded. Configure multiple targets; the scheduler rotates through the least-recently-run target. This does not imply comprehensive world-league coverage.

## Limits and operator responsibilities
- StatsBomb Open Data is historical and limited to published competitions/seasons; it is not a future fixture feed.
- Cricsheet ZIP archive download remains a separate manually invoked operation; ZIP extraction and match submission are still performed by the existing local import script.
- No automated injury, lineup, player availability, or licensed all-league fixture feed is included.
- Apply migration 0007 before using this phase. Set `INGESTION_TOKEN` as a Cloudflare Worker secret.
- The hourly Cron trigger checks Europe/Dublin local time and runs ingestion at 02:00, independently of forecast snapshots at 07:00 and 15:00.
