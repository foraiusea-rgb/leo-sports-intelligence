-- Explicit fixture-to-Betfair market mapping. Market prices remain immutable snapshots.
CREATE TABLE IF NOT EXISTS betfair_market_links (
 id TEXT PRIMARY KEY,
 fixture_id TEXT NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
 event_id TEXT NOT NULL,
 market_id TEXT NOT NULL,
 market_type TEXT NOT NULL CHECK(market_type IN ('MATCH_ODDS','OVER_UNDER_25','BOTH_TEAMS_TO_SCORE')),
 selection_map_json TEXT NOT NULL,
 mapping_status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK(mapping_status IN ('CONFIRMED','DISABLED')),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(fixture_id, market_id)
);
CREATE INDEX IF NOT EXISTS idx_betfair_links_fixture ON betfair_market_links(fixture_id,mapping_status);
CREATE INDEX IF NOT EXISTS idx_market_prices_betfair_history ON market_prices(fixture_id,source,market,captured_at);
