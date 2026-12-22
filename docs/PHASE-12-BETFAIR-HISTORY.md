# Phase 12 — Betfair market mapping and immutable history

- Adds explicit, operator-confirmed fixture-to-market mappings; selection IDs are mapped to canonical outcomes to avoid ambiguous team-name matching.
- Adds bounded read-only market-book capture in batches of 40 and stores each available-to-back quote as a timestamped row in market_prices, including market status and matched volume.
- Adds history API for chronological snapshots and mapping management endpoints protected by INGESTION_TOKEN.
- Scheduled capture runs at 06:00 and 14:00 Europe/Dublin for confirmed mappings on fixtures in the next 48 hours (bounded to 20 fixtures per run).
- Betfair delayed API access remains read-only. No order placement methods or endpoints are introduced.
- Operators must confirm mappings carefully and apply migration 0008. Suspended/closed market state is recorded when quotes are present; missing quotes are not fabricated.
- This phase does not infer a market mapping when team/selection identity is ambiguous, provide continuous streaming, or guarantee a full market catalogue. API limits and key entitlements still apply.
