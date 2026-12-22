-- Phase 3: normalized Cricsheet match, innings and delivery records.
CREATE TABLE IF NOT EXISTS cricket_innings (
  id TEXT PRIMARY KEY,
  fixture_id TEXT NOT NULL REFERENCES fixtures(id),
  innings_number INTEGER NOT NULL,
  batting_team TEXT NOT NULL,
  target_runs INTEGER,
  total_runs INTEGER NOT NULL,
  total_wickets INTEGER NOT NULL,
  legal_balls INTEGER NOT NULL,
  extras_json TEXT NOT NULL,
  UNIQUE(fixture_id, innings_number)
);
CREATE TABLE IF NOT EXISTS cricket_deliveries (
  id TEXT PRIMARY KEY,
  innings_id TEXT NOT NULL REFERENCES cricket_innings(id),
  over_number INTEGER NOT NULL,
  delivery_number INTEGER NOT NULL,
  batter TEXT NOT NULL,
  bowler TEXT NOT NULL,
  non_striker TEXT NOT NULL,
  batter_runs INTEGER NOT NULL,
  total_runs INTEGER NOT NULL,
  extras_json TEXT NOT NULL,
  wicket_json TEXT,
  legal_ball INTEGER NOT NULL,
  UNIQUE(innings_id, over_number, delivery_number)
);
CREATE INDEX IF NOT EXISTS idx_cricket_innings_fixture ON cricket_innings(fixture_id, innings_number);
CREATE INDEX IF NOT EXISTS idx_cricket_deliveries_innings ON cricket_deliveries(innings_id, over_number, delivery_number);
CREATE INDEX IF NOT EXISTS idx_cricket_deliveries_bowler ON cricket_deliveries(bowler);
