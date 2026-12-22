# Phase 7 — Verified outcome evaluation

## Scope
Replaces the `/api/metrics` placeholder with deterministic, read-only scoring of stored football forecasts. Supports complete outcome sets for 1X2, Over/Under 2.5 and BTTS. Cricket, corners, cards, handicaps and correct-score markets are excluded until settlement semantics and complete outcome spaces are implemented.

## Eligibility and leakage controls
- Only results marked `verified = 1` are eligible.
- Prediction timestamp must be strictly earlier than fixture kickoff.
- A forecast group must contain every mutually exclusive outcome exactly once.
- Probabilities must be finite, in [0,1], and sum to 1 within 0.01.
- Incomplete, duplicate, invalid and unsupported groups are counted and excluded.
- Read-only metrics are calculated from immutable prediction snapshots and verified results.

## Metrics
- Multiclass Brier score: mean sum of squared differences between outcome probabilities and the one-hot result. Lower is better; range 0–2 for these categorical forecasts.
- Categorical log loss: negative natural log of the probability assigned to the realized outcome, with a numerical floor of 1e-15.
- Uses `final_probability`, evaluating the saved forecast as presented at prediction time.

## API
`GET /api/metrics` returns summaries grouped by sport, market and model version, plus exclusion counts. No forecasts are altered and no model is automatically retrained or promoted.

## Limitations
Retrospective scoring is not proof of predictive skill. Small samples have high uncertainty. Metrics are not directly comparable across different market definitions. Cricket, extra time, abandoned matches, DLS and special settlement rules need dedicated handling. Calibration curves, confidence intervals, walk-forward model selection and promotion gates remain future work.
