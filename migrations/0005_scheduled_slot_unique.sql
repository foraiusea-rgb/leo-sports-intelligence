-- Phase 10: prevent duplicate scheduled runs when Cloudflare retries a cron invocation.
CREATE UNIQUE INDEX IF NOT EXISTS idx_prediction_runs_scheduled_slot
  ON prediction_runs(scheduled_slot)
  WHERE scheduled_slot IS NOT NULL;
