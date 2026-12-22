# Phase 13 — advanced football modelling foundation

- Adds venue-aware team xG for/against estimates with a transparent goals fallback when historical xG is unavailable.
- Requires at least three prior matches per team and uses only records before the target kickoff.
- Applies a Dixon–Coles low-score correction to a normalized score matrix.
- Derives 1X2, totals 1.5/2.5/3.5, BTTS and top correct-score probabilities from the same score matrix.
- Existing prediction snapshots remain immutable and carry a new model version at the API boundary.
- Corners, cards, player availability, lineups, injuries, Asian/European handicap and player props are not inferred without suitable point-in-time event/player data; they remain explicitly withheld for a later data/model phase.
- This remains an experimental model and requires chronological out-of-sample validation before approval. It does not assert an edge or enable betting.
