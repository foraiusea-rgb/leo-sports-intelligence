# Integrated completion release

This release extends the research system without requiring Betfair connectivity or production database access during development.

## Test cricket
- Adds a distinct Test-match result model with HOME / DRAW / AWAY outcomes.
- Uses verified prior Cricsheet results only, strictly before the target fixture kickoff.
- Applies Jeffreys smoothing to each team's historical win/draw/loss rates and combines the two teams' rates.
- Requires at least 10 prior verified Test results for each side by default.
- Persists immutable, rejected-by-default prediction snapshots with PARTIAL data quality.
- Preserves Cricsheet draw metadata in result JSON so draws are not silently treated as losses.
- Adds `POST /api/cricket/test-analyse` and exposes it through the Cricket analysis action when a selected fixture is a Test.

## Scheduled analysis
The existing 07:00 and 15:00 Europe/Dublin scheduled run now also considers upcoming Test fixtures in the next 48 hours. Test predictions use the separate empirical model and require 10 prior verified results for each team. T20/ODI scheduled forecasting remains withheld until a sufficiently validated format-aware scheduled method is available.

## Explicit limitations
This is an experimental team-form baseline, not a production-grade Test simulator. It does not model venue, toss, player availability, batting order, pitch, weather, match duration, declarations, follow-on, or opposition strength. It must not be interpreted as calibrated. No automated model promotion or bet placement is enabled.

## Operator-owned deployment checks
The repository CI validates TypeScript and automated tests. The operator remains responsible for Cloudflare deployment, production migration execution, secrets, Betfair session/connectivity, and live source coverage checks.
