# Phase 2 — historical data ingestion foundation

## What this phase adds

- A source-aware D1 migration for external fixture IDs, team match statistics, and import audit records.
- A protected StatsBomb Open Data importer. For one competition/season at a time it imports a bounded batch of match metadata, downloads event JSON, archives the original event JSON in R2, and derives team shot counts and xG from StatsBomb shot events.
- A protected Cricsheet archive downloader. It stores the original JSON ZIP in R2 and records the archive provenance. It does **not** yet unpack deliveries or create cricket fixture rows.
- An import history endpoint.

## Important scope and data quality

StatsBomb Open Data covers selected competitions/seasons, not all football leagues. It is not a comprehensive global fixture feed. It should be cited as StatsBomb when publishing research based on it, and its user agreement/terms must be followed. The importer labels the imported fixture metadata as source-verified, but xG remains an event-derived metric and is only populated where the source event records provide it.

Cricsheet supplies match JSON in ZIP archives. This phase archives the official JSON ZIP intact; it does not yet parse the archive. Cricket simulation must remain unavailable until delivery-level ingestion, format classification, and a validated simulator are added.

The importer is deliberately manual and bounded (maximum 25 matches per call). It is not automatically run by the twice-daily cron. This prevents a scheduled trigger from attempting an unbounded bulk import or unexpectedly consuming Worker resources.

## Deployment

1. Apply the new migration remotely:
   `npx wrangler d1 migrations apply leo-sports-intelligence --remote`
2. Set a strong secret (never commit or paste it into chat):
   `npx wrangler secret put INGESTION_TOKEN`
3. Deploy the Worker:
   `npm run build && npx wrangler deploy`

Protect the application with Cloudflare Access before using it. The ingestion token protects these routes, but it does not replace app-wide authentication.

## API

All endpoints require `Authorization: Bearer <INGESTION_TOKEN>`.

- `POST /api/admin/ingest/statsbomb` JSON body: `{"competition_id":<id>,"season_id":<id>,"limit":10,"offset":0}`
- `POST /api/admin/ingest/cricsheet` JSON body: `{"format":"all"}`, or `tests`, `odis`, `t20s`.
- `GET /api/admin/imports` lists recent import jobs.

StatsBomb data paths follow the published Open Data structure: `competitions.json`, `matches/{competition_id}/{season_id}.json`, and `events/{match_id}.json`. Cricsheet's JSON downloads are provided as ZIP archives. Review both providers' current terms and coverage before relying on imported data.
