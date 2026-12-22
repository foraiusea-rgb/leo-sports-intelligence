# Leo Sports Intelligence

A private, research-first football and cricket analytics application. It records timestamped forecasts, tracks results, evaluates calibration, and supports paper-only simulations.

**No betting or order placement:** this project intentionally contains no Betfair order, account-funds, transfer, or betting endpoints. Betfair integration is read-only market-data retrieval only.

## Included

- React + TypeScript + Vite dashboard
- Cloudflare Worker API
- Cloudflare D1 schema and migrations
- Cloudflare R2 binding for future raw-data archives
- Cloudflare Cron Trigger that checks Europe/Dublin local time hourly and runs at 07:00 and 15:00, including DST changes
- Immutable prediction snapshots and run identifiers
- Football Poisson baseline (1X2, totals, BTTS, correct score)
- Cricket format-aware simulation scaffold with explicit "insufficient data" status until a suitable ball-by-ball model/data adapter is configured
- Market-implied probability normalization and model/market blend
- Brier score and log-loss evaluation utilities
- Manual fixture/result/odds entry
- Betfair delayed market-data adapter placeholder; secrets stay server-side
- Paper-only staking ledger; no real-money functionality

## Important limitations

This is a deployable **starter application**, not a claim that every data source is already connected or that its predictions are profitable. Free public data coverage varies by competition, format, season and metric. Validate licensing and data terms before importing data. The football baseline is intentionally simple; the cricket engine is scaffolded and must be calibrated against ball-by-ball data before use. Do not treat forecasts as betting advice.

## Requirements

- Node.js 20+
- npm
- Cloudflare account
- Wrangler CLI (installed through project dependencies)
- GitHub account (for source control/deployment)
- Optional: Betfair delayed application key and a valid session token, configured only as Worker secrets

## Local development

```bash
npm install
npm run dev
```

The frontend proxies `/api` to the local Worker during development via Wrangler/Vite setup. In a second terminal:

```bash
npm run dev:worker
```

If you prefer, deploy the Worker and frontend together using Cloudflare Workers static assets:

```bash
npm run build
npx wrangler deploy
```

## Cloudflare setup

1. Create a D1 database named `leo-sports-intelligence`.
2. Copy the generated database ID into `wrangler.toml` (`database_id`).
3. Create an R2 bucket named `leo-sports-intelligence-data`.
4. Apply migrations:

```bash
npx wrangler d1 migrations apply leo-sports-intelligence --remote
```

5. Add secrets (never commit them):

```bash
npx wrangler secret put BETFAIR_APP_KEY
npx wrangler secret put BETFAIR_SESSION_TOKEN
npx wrangler secret put APP_ADMIN_PASSWORD
```

`APP_ADMIN_PASSWORD` is reserved for a future authentication integration in this starter; it is not yet wired into a login screen. **Do not expose this deployment publicly until you have enabled Cloudflare Access** (or implemented and tested equivalent authentication).

6. Build and deploy:

```bash
npm run build
npx wrangler deploy
```

Cloudflare will provide a `workers.dev` subdomain if enabled for your account.

## GitHub

Create a private GitHub repository, upload the contents of this folder (not the ZIP itself), then connect the repository to Cloudflare Workers Builds or deploy using GitHub Actions. Never commit `.dev.vars`, `.env`, keys, tokens, or real personal data.

## Twice-daily schedule and daylight saving

Cloudflare cron expressions use UTC. Rather than hard-code Dublin's changing UTC offset, the Worker runs an hourly trigger and checks the `Europe/Dublin` clock. It creates an idempotent scheduled-run record only at local 07:00 and 15:00. **This starter does not yet ingest feeds or generate scheduled predictions**; those jobs must be connected to licensed data adapters and model pipelines. The trigger becomes active only after deployment.

## Betfair

Configure the **delayed** application key first. The adapter uses the read-only `listMarketCatalogue` and `listMarketBook` operations only. The session token may expire and must be refreshed securely. The adapter is deliberately fail-closed if credentials are absent. Betfair may impose terms, access and data-use restrictions; verify current official terms before relying on the feed. No orders are placed.

## Data quality and modelling

- All manually entered fixtures/odds/results are marked `MANUAL`.
- Missing metrics are not imputed silently.
- Football uses a transparent independent-Poisson baseline from manually supplied expected goals (`lambdaHome`, `lambdaAway`); do not use it as a production-grade model without historical training and walk-forward validation.
- Cricket is marked `INSUFFICIENT_DATA` until ball-by-ball ingestion and a validated format-specific simulator are implemented.
- Model/market blend weight defaults to 0.5 and is a configuration baseline, not a learned optimal weight.
- Predictions are snapshots: later runs create new rows and do not overwrite earlier forecasts.
- Evaluation includes Brier score and log loss. Expand to calibration plots, closing-price comparisons and walk-forward retraining before trusting results.

## API overview

- `GET /api/health`
- `GET /api/fixtures`
- `POST /api/fixtures`
- `POST /api/odds`
- `POST /api/results`
- `POST /api/analyse` (creates immutable prediction snapshot)
- `GET /api/predictions`
- `GET /api/metrics`
- `POST /api/paper/record` (paper simulation only)
- `GET /api/betfair/markets` (read-only; requires configured credentials)

Authentication is not implemented in this starter. Protect the deployment with Cloudflare Access before opening it to anyone or importing sensitive data. Review the security checklist.
