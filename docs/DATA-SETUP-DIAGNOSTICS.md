# Data setup and diagnostics dashboard

The Data Setup navigation panel provides an operator workflow for the existing bounded ingestion endpoints.

## Security
- The operator pastes the Worker `INGESTION_TOKEN` into a password input.
- The token remains only in React component memory and is sent as a Bearer token over HTTPS to protected endpoints.
- The token is not persisted to local storage, session storage, D1, or source code.
- Reloading the page clears the token. Clear the field when finished.
- This is an operator convenience, not a substitute for perimeter access controls. The app's existing endpoint access policy remains unchanged.

## Football: StatsBomb Open Data
1. Discover the source's published competition/season catalogue.
2. Select a specific competition-season entry.
3. Import a bounded page immediately (1–25 matches) using an explicit offset.
4. Advance the offset to continue pagination. Imports are idempotent by source/external match ID.
5. Optionally add a scheduled target. The scheduled job imports one page, capped at ten matches, during the Dublin-local 02:00 slot.

StatsBomb Open Data is a limited published dataset, not a comprehensive global fixtures or results feed. It should not be described as all leagues or current upcoming fixtures.

## Cricket: Cricsheet JSON
- The panel accepts multiple extracted individual Cricsheet JSON files.
- Each file is uploaded to the existing protected single-match endpoint with its filename for idempotent identity.
- Each accepted match creates/updates its fixture, innings, delivery rows and result.
- The panel does not accept ZIP archives. The current ZIP endpoint only archives the ZIP in R2; extract JSON files locally first.
- Each JSON file remains subject to the endpoint's 5 MB and 5,000-delivery limits. Large batches should be split into manageable selections.

## Coverage diagnostics
`GET /api/data/coverage` reports D1 fixture counts, football competition/season counts, event-stat coverage and cricket innings/delivery counts. It also reports cricket delivery totals grouped by format and batting team, allowing operators to compare available history against the ball-by-ball model's 500-delivery-per-team minimum.

These are database counts, not a guarantee of complete or licensed source coverage. Cricket coverage requires migrations 0003 and later to be applied. If the schema is missing, the endpoint reports cricket coverage unavailable rather than fabricating counts.

## Operational boundaries
- No automatic all-league fixture discovery is provided.
- No ZIP extraction or bulk Cricsheet archive parsing occurs in the Worker.
- No Betfair order placement is added.
- This panel does not perform production database migrations.
