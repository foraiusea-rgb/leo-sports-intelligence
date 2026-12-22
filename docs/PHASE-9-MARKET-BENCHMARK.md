# Phase 9 — historical market benchmark

Adds a read-only comparison of saved market prices and Leo forecast snapshots on the same verified fixtures.

## Endpoint
`GET /api/benchmark/markets`

Uses saved `market_prices` rows and forecasts that join to verified results. Only supported football markets are scored: 1X2, Over/Under 2.5 and BTTS.

## Method
- Filters all prices and forecast snapshots to timestamps strictly before kickoff.
- For each fixture/source/market/outcome, selects the latest eligible saved price.
- Requires a complete mutually exclusive outcome set.
- Requires all outcome prices in a snapshot to be within 15 minutes of one another.
- Converts decimal odds to implied probabilities and normalizes to remove the overround.
- Computes categorical Brier score and log loss for market probabilities and saved Leo final probabilities.
- Reports paired model-versus-market metrics on exactly the same fixtures.

## Important limits
This evaluates only market snapshots that were actually saved. It does not retrieve missing historical odds, infer closing prices, or treat a present-day/manual price as historical. Capture timestamps must be trustworthy. Existing manually entered prices are captured at submission time. No market data means no market benchmark. It is not evidence of a betting edge; use sample counts and out-of-sample periods when interpreting metrics.

The endpoint is read-only. It does not change model weights, calibrate forecasts, create paper positions or enable real orders.
