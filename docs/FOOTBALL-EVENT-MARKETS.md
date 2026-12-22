# Football event markets and Test cricket extension

## Football corners and cards
The StatsBomb Open Data event importer now extracts team-level corners, yellow cards and red cards alongside xG/shots. Event counts are written as `EVENT_STATS_V2` rows. The schema extension is in `migrations/0010_football_event_stats.sql`.

The `POST /api/football/event-markets` endpoint requires at least five prior verified event-stat rows for each team in the same competition, strictly before kickoff. It estimates total corners and cards from team averages and produces Over/Under distributions for corners 8.5/9.5/10.5 and cards 2.5/3.5/4.5 using independent Poisson totals. Snapshots are immutable, PARTIAL, rejected by default.

This is not a calibrated model. It does not adjust for venue, opposition, referee, tactical setup, lineups, game state or competition-specific card/corner rates. StatsBomb Open Data coverage is limited; missing observations cause rejection rather than imputation.

## Test cricket
See `worker/cricket-test.ts` and `POST /api/cricket/test-analyse`. It estimates HOME/DRAW/AWAY from prior verified Test match outcomes and preserves Cricsheet draw metadata. It is an experimental team-form baseline, not a Test match simulator.

## Operator deployment
Apply migrations in lexical order, including 0010, before enabling the event-stat endpoint. The repository CI cannot validate production D1 state. The operator owns production migration and live source checks.
