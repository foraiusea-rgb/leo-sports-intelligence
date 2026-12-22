# Phase 10 — scheduled pre-match football snapshots

Connects the existing hourly Cloudflare Cron Trigger to an actual scheduled analysis instead of a placeholder run record.

## Schedule
The Worker checks Europe/Dublin local time and runs at 07:00 and 15:00. The hourly UTC cron remains DST-aware because the Worker determines the local hour at execution time. Each local date/time slot is unique; a partial unique D1 index prevents duplicate slot creation.

## Forecast workflow
- Selects upcoming football fixtures in the next 48 hours.
- Retrieves verified completed football results from the same competition, strictly before each fixture's kickoff.
- Requires at least 12 prior league matches and at least 3 prior matches for each team.
- Estimates expected goals from rolling team goals-for/goals-against and league home/away scoring averages.
- Generates 1X2, Over/Under 2.5 and BTTS with the existing Poisson score model.
- Saves immutable, timestamped prediction rows with the scheduled run ID.
- Records fixtures skipped for insufficient history.

## Explicit exclusions and limitations
- This is an experimental goals-only baseline, not a trained or approved production model.
- It does not ingest fixtures, retrieve results, capture Betfair prices, reconstruct xG, check injuries/lineups, model player availability or create a market blend.
- It does not automatically forecast cricket. The current cricket bootstrap remains a separate manually triggered experiment and is not promoted into the schedule.
- Predictions are stored with accepted=0 and a clear research-only rejection reason.
- No real orders or betting actions are possible.
- Fixtures must already exist in D1. The schedule will not create them or invent missing data.

## Deployment
Apply migration `0005_scheduled_slot_unique.sql` before relying on scheduled runs, then deploy the updated Worker. The existing Cron Trigger is `0 * * * *`; no cron change is required.
