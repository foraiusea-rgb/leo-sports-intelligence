# Phase 14 — frontend integration

This phase connects existing read-only/research APIs to the web application.

## Added screens
- Leo Football: runs the advanced xG / Dixon–Coles endpoint for a selected football fixture and displays expected goals, derived market probabilities and top correct scores.
- Data & Betfair: displays recorded source health/import history, model registry, paired market benchmark and saved Betfair price snapshots for a selected fixture.
- Backtesting & Research: runs the chronological football walk-forward endpoint for an exact competition name and displays sample counts, Brier score and log loss.

## Guardrails
- The UI displays backend errors instead of fabricating data.
- Betfair display is read-only; it does not place orders or trigger a capture.
- Source-health coverage is explicitly described as recorded import health, not proof of full competition coverage.
- Backtests remain diagnostics, not evidence of guaranteed predictive edge.
- Existing manual fixture, odds, cricket experiment, prediction and evaluation screens remain available.
- Admin endpoints requiring INGESTION_TOKEN are not exposed as unauthenticated write controls.

## Deployment
The frontend and Worker are built/deployed together through the configured Cloudflare Workers Build pipeline. Cloudflare deployment status must be verified by the operator after merge.
