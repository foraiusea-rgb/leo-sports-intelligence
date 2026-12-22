-- Phase 6: indexes to support format/competition-scoped cricket history queries.
CREATE INDEX IF NOT EXISTS idx_cricket_fixtures_scope
  ON fixtures(sport, competition, format, status, start_time);
CREATE INDEX IF NOT EXISTS idx_cricket_innings_team
  ON cricket_innings(batting_team, fixture_id);
