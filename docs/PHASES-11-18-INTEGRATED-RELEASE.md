# Phases 11–18 integrated release plan and operational boundary

This release adds production foundations; it does not claim every external feed or advanced model is operational merely because code has merged.

## Phase 11 — Data collection
- Existing StatsBomb bounded imports and Cricsheet archive/individual JSON import remain source-aware and idempotent.
- Coverage is limited by published competitions and seasons.
- A universal fixture crawler is not enabled: no licensed all-league fixture provider is configured. Do not silently substitute scraped feeds.
- Cricsheet ZIPs are archived intact; delivery-level import requires the existing local importer to submit each JSON file.

## Phase 12 — Betfair
- Existing adapter is read-only and exposes catalogue/book methods only; no order placement code exists.
- Persisting prices requires event/selection-to-fixture matching and timestamped market-book capture tested against the delayed key. Never infer closing prices.
- Configure BETFAIR_APP_KEY and BETFAIR_SESSION_TOKEN as Worker secrets; verify API permissions and delay policy.

## Phase 13 — Football modelling
- Current baseline remains goals-only Poisson with 1X2, O/U 2.5 and BTTS.
- Point-in-time xG, injuries, lineups, player availability, corners, cards, handicap and correct-score models are not production-ready until licensed data and chronological validation datasets exist.

## Phase 14 — Cricket modelling
- Cricsheet ball-by-ball ingestion exists. Current score bootstrap is experimental and limited to T20/ODI.
- Test, player/venue/opposition-adjusted and ball-by-ball match-state models remain withheld until independently validated by format.

## Phase 15 — Learning and governance
- Existing evaluation and chronological backtesting use verified outcomes and pre-event snapshots.
- Model registry records candidates and validation evidence. Automated retraining/promotion must not run without predeclared walk-forward thresholds, sufficient samples and rollback tests.
- No self-modifying model or silent parameter promotion.

## Phase 16 — OpenRouter
- AI is explanation-only; deterministic model outputs remain authoritative.
- Configure OPENROUTER_API_KEY and optionally OPENROUTER_MODEL (default openrouter/auto) as Worker secrets/variables. Requests and prompt versions are auditable.

## Phase 17 — Dashboard
- Existing frontend shows fixtures, snapshots, basic metrics and settings.
- Market movement, full data-quality observability, governance and daily reports require corresponding feeds and UI wiring; do not present empty charts as coverage.

## Phase 18 — Production security and operations
- Protect the entire application with Cloudflare Access. Restrict admin endpoints with INGESTION_TOKEN; use a separate high-entropy secret and rotate it.
- Never put Worker secrets in frontend code or GitHub.
- Apply migrations 0002–0006 in order if not already applied. Migration 0005 was applied manually according to handoff; verify before rerunning migration history.
- Deploy latest main Worker/assets after merge; verify health, metrics, benchmark and scheduled-run records.
- Configure and test D1/R2 backups. CI does not validate production credentials, licensing, account limits or live API availability.

## Required secrets
- INGESTION_TOKEN — ingestion/admin bearer token
- BETFAIR_APP_KEY and BETFAIR_SESSION_TOKEN — read-only Betfair credentials
- OPENROUTER_API_KEY — optional explanation provider
- OPENROUTER_MODEL — optional model override

## Safety invariant
No order placement, stake execution or real-money wagering feature. Paper positions are simulations only.
