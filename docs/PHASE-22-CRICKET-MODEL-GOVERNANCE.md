# Phase 22 — Cricket model validation governance

## Changes
- Cricket model comparisons now use explicit Cricsheet winner metadata when available, so super-over decisions are scored against the declared winner rather than a tie inferred from regulation innings totals.
- Candidate and baseline distributions are validated independently: each must contain exactly one probability for each HOME/TIE/AWAY outcome, probabilities must be finite and bounded, and the total must be normalized.
- Comparisons include only fixtures with complete valid distributions for both versions and the same resolved actual outcome.
- Cricket calibration diagnostics also consume explicit winner metadata.
- Added a read-only `GET /api/models/validation-history?sport=CRICKET&market=CRICKET_MATCH_WIN&limit=20` endpoint and dashboard audit-history panel.

## Existing operator validation endpoint
`POST /api/admin/models/validate` remains protected by `INGESTION_TOKEN`. For cricket use `market: CRICKET_MATCH_WIN`, distinct candidate and baseline versions, and at least 100 fixtures by default (minimum 100).

## Governance
A candidate is labelled a dual-metric winner only when both Brier score and log loss are lower on the same paired verified fixtures. This does not promote or deploy a model. Promotion remains a separate explicit governance decision.

## Important data limitation
Cricsheet imports preserve the declared winner. For legacy manually entered cricket results or other sources without winner metadata, outcome resolution falls back to stored home/away score totals. Such records may not encode super-over outcomes correctly and should be excluded or corrected before model validation.

No schema migration is required. No automatic retraining, model promotion, paper positions or order placement are added.