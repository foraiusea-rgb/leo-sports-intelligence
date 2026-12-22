-- Phase 2: source-aware historical data ingestion.
ALTER TABLE fixtures ADD COLUMN external_id TEXT;
ALTER TABLE fixtures ADD COLUMN source TEXT NOT NULL DEFAULT 'MANUAL';
CREATE UNIQUE INDEX IF NOT EXISTS idx_fixtures_source_external ON fixtures(source, external_id);

CREATE TABLE IF NOT EXISTS team_match_stats (
  id TEXT PRIMARY KEY,
  fixture_id TEXT NOT NULL REFERENCES fixtures(id),
  team_name TEXT NOT NULL,
  source TEXT NOT NULL,
  metric_set TEXT NOT NULL,
  xg_for REAL,
  shots INTEGER,
  shots_on_target INTEGER,
  raw_object_key TEXT,
  captured_at TEXT NOT NULL,
  UNIQUE(fixture_id, team_name, source, metric_set)
);

CREATE TABLE IF NOT EXISTS data_imports (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  import_type TEXT NOT NULL,
  status TEXT NOT NULL,
  competition_id TEXT,
  season_id TEXT,
  archive_key TEXT,
  records_seen INTEGER NOT NULL DEFAULT 0,
  records_imported INTEGER NOT NULL DEFAULT 0,
  records_skipped INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  details_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_team_match_stats_fixture ON team_match_stats(fixture_id);
CREATE INDEX IF NOT EXISTS idx_data_imports_source ON data_imports(source, started_at);
