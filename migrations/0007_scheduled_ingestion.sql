-- Phase 11: operator-selected, bounded scheduled source ingestion.
CREATE TABLE IF NOT EXISTS ingestion_targets (
 id TEXT PRIMARY KEY,
 source TEXT NOT NULL CHECK(source IN ('STATSBOMB_OPEN_DATA')),
 competition_id TEXT NOT NULL,
 season_id TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 page_size INTEGER NOT NULL DEFAULT 5 CHECK(page_size BETWEEN 1 AND 10),
 next_offset INTEGER NOT NULL DEFAULT 0 CHECK(next_offset >= 0),
 last_run_at TEXT,
 last_status TEXT,
 last_error TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(source, competition_id, season_id)
);
CREATE INDEX IF NOT EXISTS idx_ingestion_targets_schedule ON ingestion_targets(active, last_run_at);
