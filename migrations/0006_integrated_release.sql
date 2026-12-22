-- Integrated release foundations: exchange provenance, model governance and AI audit.
ALTER TABLE market_prices ADD COLUMN market_id TEXT;
ALTER TABLE market_prices ADD COLUMN selection_id TEXT;
ALTER TABLE market_prices ADD COLUMN market_status TEXT;
ALTER TABLE market_prices ADD COLUMN total_matched REAL;
CREATE INDEX IF NOT EXISTS idx_market_prices_exchange_market ON market_prices(market_id, captured_at);
CREATE TABLE IF NOT EXISTS model_registry (model_version TEXT PRIMARY KEY, sport TEXT NOT NULL, market_family TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('CANDIDATE','APPROVED','RETIRED','REJECTED')), validation_json TEXT NOT NULL, created_at TEXT NOT NULL, promoted_at TEXT);
CREATE TABLE IF NOT EXISTS ai_explanations (id TEXT PRIMARY KEY, subject_type TEXT NOT NULL, subject_id TEXT, provider TEXT NOT NULL, model TEXT NOT NULL, prompt_version TEXT NOT NULL, input_hash TEXT NOT NULL, explanation TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_ai_explanations_subject ON ai_explanations(subject_type, subject_id, created_at);
CREATE TABLE IF NOT EXISTS source_health (source TEXT PRIMARY KEY, last_success_at TEXT, last_failure_at TEXT, last_error TEXT, consecutive_failures INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
