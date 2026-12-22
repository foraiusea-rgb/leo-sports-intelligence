# Phase 21 — Leo Cricket dashboard integration

Adds a dedicated Leo Cricket · Backtesting workspace to the application navigation.

## Dashboard capabilities
- Select T20 or ODI, optionally filter by exact competition, set bounded simulation count and prior-innings threshold.
- Run the chronological cricket backtest through `POST /api/backtest/cricket`.
- Review scored fixture count, Brier score, log loss, model version, exclusion counts and the latest 20 scored fixtures.
- Review stored cricket prediction calibration from `GET /api/learning/diagnostics?market=CRICKET_MATCH_WIN`.

## Interpretation
The backtest and stored-snapshot calibration are different datasets and should not be conflated. The current backtest scores the experimental innings bootstrap. Calibration diagnostics summarize previously stored forecast snapshots. This release does not add candidate-vs-baseline comparison; model governance remains a separate protected API and requires a minimum paired sample.

## Limitations
The underlying bootstrap omits toss/chase mechanics, opposition strength, venue, player availability, weather and DLS. No Test cricket support, automatic promotion, retraining or real orders are introduced. Results are dependent on verified historical Cricsheet coverage.

## Deployment
No schema migration is added in this phase. Deploy the Worker/frontend through the existing Cloudflare workflow after merging; production deployment is not performed by this repository change.