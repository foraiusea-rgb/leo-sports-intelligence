-- Event-derived football metrics from StatsBomb open event data.
ALTER TABLE team_match_stats ADD COLUMN corners_for INTEGER;
ALTER TABLE team_match_stats ADD COLUMN yellow_cards INTEGER;
ALTER TABLE team_match_stats ADD COLUMN red_cards INTEGER;
CREATE INDEX IF NOT EXISTS idx_team_match_stats_source_metric ON team_match_stats(source,metric_set,fixture_id);
