-- Phase 16: auditable calibration and model-promotion history.
CREATE TABLE IF NOT EXISTS model_validation_runs (
 id TEXT PRIMARY KEY,
 candidate_version TEXT NOT NULL,
 baseline_version TEXT NOT NULL,
 sport TEXT NOT NULL,
 market TEXT NOT NULL,
 sample_size INTEGER NOT NULL,
 candidate_brier REAL NOT NULL,
 baseline_brier REAL NOT NULL,
 candidate_log_loss REAL NOT NULL,
 baseline_log_loss REAL NOT NULL,
 candidate_wins INTEGER NOT NULL,
 validation_json TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_model_validation_candidate ON model_validation_runs(candidate_version,created_at);
