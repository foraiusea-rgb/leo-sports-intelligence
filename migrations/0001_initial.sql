PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS fixtures (
  id TEXT PRIMARY KEY,
  sport TEXT NOT NULL CHECK (sport IN ('FOOTBALL','CRICKET')),
  competition TEXT NOT NULL,
  season TEXT,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  start_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SCHEDULED',
  format TEXT,
  data_quality TEXT NOT NULL DEFAULT 'MANUAL',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS market_prices (
  id TEXT PRIMARY KEY,
  fixture_id TEXT NOT NULL REFERENCES fixtures(id),
  market TEXT NOT NULL,
  outcome TEXT NOT NULL,
  decimal_odds REAL NOT NULL CHECK (decimal_odds > 1),
  source TEXT NOT NULL DEFAULT 'MANUAL',
  captured_at TEXT NOT NULL,
  snapshot_run_id TEXT
);

CREATE TABLE IF NOT EXISTS results (
  fixture_id TEXT PRIMARY KEY REFERENCES fixtures(id),
  home_score REAL,
  away_score REAL,
  result_json TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'MANUAL',
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prediction_runs (
  id TEXT PRIMARY KEY,
  run_type TEXT NOT NULL,
  scheduled_slot TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL,
  model_version TEXT NOT NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS predictions (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES prediction_runs(id),
  fixture_id TEXT NOT NULL REFERENCES fixtures(id),
  sport TEXT NOT NULL,
  market TEXT NOT NULL,
  outcome TEXT NOT NULL,
  model_probability REAL,
  market_probability REAL,
  final_probability REAL,
  fair_odds REAL,
  available_odds REAL,
  estimated_edge REAL,
  accepted INTEGER NOT NULL DEFAULT 0,
  rejection_reason TEXT,
  data_quality TEXT NOT NULL,
  model_version TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS paper_positions (
  id TEXT PRIMARY KEY,
  prediction_id TEXT NOT NULL REFERENCES predictions(id),
  simulated_stake REAL NOT NULL CHECK (simulated_stake > 0),
  simulated_odds REAL NOT NULL CHECK (simulated_odds > 1),
  status TEXT NOT NULL DEFAULT 'OPEN',
  simulated_pnl REAL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  settled_at TEXT
);

CREATE TABLE IF NOT EXISTS model_metrics (
  id TEXT PRIMARY KEY,
  sport TEXT NOT NULL,
  market TEXT NOT NULL,
  model_version TEXT NOT NULL,
  sample_size INTEGER NOT NULL,
  brier_score REAL,
  log_loss REAL,
  calculated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fixtures_start ON fixtures(start_time);
CREATE INDEX IF NOT EXISTS idx_predictions_fixture ON predictions(fixture_id);
CREATE INDEX IF NOT EXISTS idx_predictions_run ON predictions(run_id);
CREATE INDEX IF NOT EXISTS idx_prices_fixture_market ON market_prices(fixture_id, market, captured_at);
