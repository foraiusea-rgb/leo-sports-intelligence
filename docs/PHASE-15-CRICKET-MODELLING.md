# Phase 15 — format-aware cricket modelling foundation

## Scope
Adds a deterministic, bounded innings-bootstrap engine for T20 and ODI using normalized Cricsheet innings observations (runs, wickets and legal balls). The engine requires at least 20 innings per team, enforces format ball limits (120 T20; 300 ODI), has reproducible seeded simulations, and reports descriptive sample diagnostics.

## Explicit limitations
This is an experimental empirical baseline, not a ball-by-ball match simulator and not a calibrated probability model. The current bootstrap samples observed team innings totals independently. It does not model toss, batting order/chase dynamics, opposition strength, venue, player availability, weather, rain interruptions or DLS. A draw is not a realistic limited-overs outcome but is retained as an explicit score-tie category; super-over rules are not represented. Test cricket is deliberately withheld until a separate multi-innings model accounts for declarations, follow-ons, remaining time and draw probability.

## Validation
Vitest covers deterministic reproducibility, probability normalization, sample thresholds, format bounds, invalid simulation counts and explicit Test-format rejection. Predictions remain research-only and are not approved or actionable.

## Next work
A subsequent cricket phase should implement innings-state/ball-by-ball simulation and format-specific chronological backtests before any calibration or model promotion.
