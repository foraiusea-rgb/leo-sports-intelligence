# Integrated completion work — empirical cricket ball-by-ball engine

## Delivered
- Adds a distinct T20/ODI delivery-level simulation using normalized Cricsheet delivery records.
- Samples empirical delivery outcomes by broad innings phase (powerplay, middle, death).
- Counts legal deliveries separately from illegal extras.
- Applies wicket termination and 20/50-over innings limits.
- Simulates both toss orders and a target chase.
- Uses verified historical matches strictly before the target fixture.
- Saves immutable, rejected research snapshots and audit events.
- Adds the endpoint `POST /api/cricket/ball-by-ball-analyse`.
- Connects the Leo Cricket prediction lab to the new endpoint.

## Input and safeguards
- Requires T20 or ODI.
- Requires at least 500 historical deliveries per team by default (configurable from 100 to 100,000).
- Requires at least 1,000 and allows at most 100,000 simulations.
- Historical sample is limited to the same competition and format, with verified results and kickoff before the target.
- Insufficient history returns a 422 response; the engine does not invent replacement observations.

## Limitations
This is an empirical bootstrap, not a fully player-aware cricket simulator. It samples deliveries independently within broad phases. It does not model batter/bowler matchups, opposition strength, venue, pitch, player availability, weather or DLS. It is not calibrated or approved. Test cricket remains unsupported because it needs multi-innings, follow-on, declaration and time-to-draw logic. No real-money actions exist.
