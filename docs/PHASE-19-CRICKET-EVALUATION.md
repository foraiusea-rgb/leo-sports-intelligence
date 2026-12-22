# Phase 19 — Cricket evaluation and learning diagnostics

## Scope
This phase extends the existing, deterministic learning diagnostics to the limited-overs cricket winner market `CRICKET_MATCH_WIN`.

- Outcomes are `HOME`, `TIE`, and `AWAY`; tied scorecards are not incorrectly classified as a home or away win.
- Reliability bins use only verified results and prediction snapshots created strictly before fixture start.
- Model comparisons use paired fixtures, latest eligible pre-start snapshots per model, and the same minimum-sample governance threshold as football (default 100, configurable 100–10,000).
- Validation records persist the sport as CRICKET in `model_validation_runs`.
- No model is automatically promoted and no probabilities are recalibrated by this phase.

## API
- `GET /api/learning/diagnostics?market=CRICKET_MATCH_WIN`
- Optional `model_version=<version>` filter.
- `POST /api/admin/models/validate` accepts `market: "CRICKET_MATCH_WIN"`, `candidate_version`, `baseline_version`, and optional `minimum_fixtures`; requires the existing `INGESTION_TOKEN` Bearer authorization.

Football markets remain unchanged: `1X2`, `OVER_2_5`, and `BTTS`.

## Data eligibility
Only cricket fixtures with a verified result, a supported market distribution, and a snapshot strictly before scheduled start are eligible. Incomplete outcome sets, invalid probabilities, unverified results, and post-start predictions are excluded. The comparison pairs models on fixture identity, not run ID, because separate model runs naturally have different run identifiers.

## Limitations
- Only the existing T20/ODI winner probability market is evaluated. Test cricket remains unsupported.
- The current innings bootstrap remains experimental and is not made more accurate by adding evaluation.
- Calibration bins are descriptive. This phase does not fit calibration transforms, retrain parameters, tune weights, or promote candidates.
- Scores are meaningful only when enough reliable, point-in-time historical predictions and verified outcomes have been recorded.
