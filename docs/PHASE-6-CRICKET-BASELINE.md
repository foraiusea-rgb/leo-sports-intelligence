# Phase 6 — experimental cricket simulation baseline

## What is included

- A deterministic-seed empirical innings-score bootstrap model for T20 and ODI fixtures.
- Historical innings are selected only from the same exact competition and format, and only for the two named teams.
- At least 20 prior innings per team are required. The model refuses to issue a result when the threshold is not met.
- 20,000 paired simulations by default (configurable from 1,000 to 100,000).
- Immutable prediction-run and outcome snapshots are stored in the existing prediction tables.
- A UI action is available in Leo Cricket for eligible T20/ODI fixtures.
- Unit tests cover repeatability, probability totals, expected ordering under separated score distributions, and input guards.

## Important limitations

This is a research baseline, not a validated production cricket model. It samples historical team innings totals independently and compares them. It does not yet model innings order, target/chase state, overs remaining, wickets in hand, toss, venue, player availability, batting/bowling matchups, opponent strength, rain/DLS, super overs, or Test-match multi-innings outcomes. The historical sample can be affected by changing team strength and schedule composition. No market blend is applied. Predictions are marked PARTIAL, are always rejected for action (accepted=0), and carry an explicit experimental warning.

Tests and formats other than T20/ODI remain withheld. Do not interpret these probabilities as a recommendation or evidence of an edge.

## Deployment

1. Merge the Phase 6 PR after CI passes.
2. Deploy the updated Worker and apply migration 0004_cricket_model_indexes.sql using the repository's normal Wrangler D1 migration workflow. Do not run it twice manually if Wrangler reports it as applied.
3. Historical Cricsheet imports must exist in the same competition and format. The model needs at least 20 completed innings for each fixture team.
4. Open Leo Cricket, select a T20 or ODI fixture, and run the experimental simulation. If data is insufficient, the API reports the sample sizes and refuses to create a snapshot.

## API

POST /api/cricket/analyse

Body: { fixture_id: "existing-fixture-id", simulations: 20000, seed: 20261222 }

The endpoint only reads historical normalized innings, creates an immutable run, and stores HOME/TIE/AWAY probability snapshots. It does not place orders or modify historical results.
