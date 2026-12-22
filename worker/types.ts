export interface Env {
  DB: D1Database;
  DATA_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  BETFAIR_APP_KEY?: string;
  BETFAIR_SESSION_TOKEN?: string;
  APP_ADMIN_PASSWORD?: string;
  INGESTION_TOKEN?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
}
