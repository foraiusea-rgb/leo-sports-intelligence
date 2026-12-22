# Phase 20 — Chronological cricket backtesting

## API
`POST /api/backtest/cricket`

Optional JSON fields:
- `competition`: exact competition name. Omit to use all stored competitions.
- `format`: `T20` or `ODI`. Omit to include both.
- `simulations`: 1,000–10,000 per eligible historical fixture (default 2,000).
- `minimum_prior_innings`: 20–300 per team (default 20).

The endpoint returns a chronological report with scored fixture rows, skipped-data counts, multiclass Brier score and log loss. It does not create predictions, alter model versions, or create paper positions.

## Leakage controls
- Fixtures are processed in ascending start-time order.
- A fixture's training sample includes only innings whose match start time is strictly earlier than the fixture under test.
- Historical innings are restricted to the same competition, format and batting-team identity.
- Only innings belonging to fixtures with verified results are loaded.
- The minimum prior innings requirement is applied separately to each side.
- The actual outcome uses Cricsheet's explicit winner metadata when available (important for super-over decisions); otherwise the stored first-two-innings totals determine HOME/TIE/AWAY.
- Only T20 and ODI are supported. Test cricket is excluded.

## Cricsheet score persistence
Cricsheet imports now populate the numeric home/away score columns from the first two innings as well as preserving the full innings and winner metadata in result_json. The explicit winner is authoritative when a super-over determines the match. The existing Cricsheet teams ordering is used as the stored fixture side ordering; it is not an independent claim about venue home advantage.

## Interpretation and limitations
This is a research backtest of the existing empirical innings bootstrap, not a production-quality cricket forecast. The model independently samples historical innings totals and still omits toss/chase mechanics, opponent strength, venue, player availability, weather and DLS. A successful backtest does not establish a predictive edge. Results depend on sufficient verified historical Cricsheet coverage and accurate competition/format/team naming.