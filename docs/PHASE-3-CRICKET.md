# Phase 3 — Cricsheet ball-by-ball normalization

This phase adds D1 tables for innings and deliveries and a protected single-match JSON ingestion endpoint.

## Endpoint

`POST /api/admin/ingest/cricsheet-match`

Headers:
- `Authorization: Bearer <INGESTION_TOKEN>`
- `Content-Type: application/json`

Body: the raw JSON object for one Cricsheet match (not a ZIP archive). Maximum request size is 5 MB and maximum 5,000 deliveries. Original JSON is preserved in R2; normalized innings and delivery rows are stored in D1. Re-imports replace the innings delivery rows for the same source match.

## Current limits

- The archive downloader in Phase 2 stores ZIP files only. It does not automatically extract ZIP entries or submit them to this endpoint.
- Supply individual Cricsheet JSON files to this endpoint using a trusted, controlled ingestion process.
- Match winner and innings scores are recorded where present; draw/tie/no-result semantics require additional result settlement logic.
- No cricket forecast probabilities are generated. Format-specific simulation, player-role features, super-over handling, Duckworth–Lewis–Stern handling, and calibration are separate future work.
- The match identity key is provisional and should be upgraded to a canonical source match identifier when available in the source metadata.

## Deployment

Apply `0003_cricket_ball_by_ball.sql` after migrations 0001 and 0002, set/retain `INGESTION_TOKEN`, then deploy. Keep Cloudflare Access enabled for the application.
