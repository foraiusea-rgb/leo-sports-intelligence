# Phase 8 — chronological historical backtesting

This phase adds an explicitly experimental, deterministic football walk-forward backtest.

## Method
- Reads completed fixtures with verified scores.
- Sorts matches chronologically.
- For each target fixture, uses only strictly earlier matches in the same competition.
- Requires configurable minimum prior league matches and appearances for each team.
- Estimates team goals-for/goals-against rates from prior results, applies them to competition home/away scoring averages, then derives 1X2, Over/Under 2.5 and BTTS with the existing independent Poisson score model.
- Reports Brier score and categorical log loss by market, plus per-fixture probability snapshots.

## Endpoint
`POST /api/backtest/football`
```json
{"competition":"Premier League","from":"2020-08-01T00:00:00Z","to":"2025-08-01T00:00:00Z","min_team_matches":3,"min_league_matches":12}
```
The competition field is required. Dates are optional ISO timestamps; `to` is exclusive. This endpoint reads only rows with `results.verified=1` and completed fixtures. It does not write predictions or mutate approved model versions.

## Important limits
This is not a production forecast. It uses actual historical goals only; it does not reconstruct historical xG, injuries, lineups, odds, team strength at the time, venue effects, or data availability timestamps beyond match chronology. It is not a comparison with the bookmaker market. It can suffer from schedule/opponent-strength bias and has not been validated on a held-out season. Do not interpret metrics as evidence of a betting edge. Use it to expose data sufficiency and test the pipeline before adding richer point-in-time features.

## Validation
Automated tests cover chronological ordering, deterministic output, competition isolation, history thresholds, and a future-match leakage regression test.
