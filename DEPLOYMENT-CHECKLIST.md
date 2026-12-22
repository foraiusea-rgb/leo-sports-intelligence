# Deployment checklist

- [ ] Create a **private** GitHub repository.
- [ ] Upload all project files.
- [ ] Create Cloudflare D1 database and replace `database_id` in `wrangler.toml`.
- [ ] Create R2 bucket with the configured name.
- [ ] Apply migrations remotely.
- [ ] Set `BETFAIR_APP_KEY` and `BETFAIR_SESSION_TOKEN` as Worker secrets only if using Betfair.
- [ ] Set `APP_ADMIN_PASSWORD`; put Cloudflare Access in front of the app.
- [ ] Run `npm run build`.
- [ ] Deploy with `npx wrangler deploy`.
- [ ] Open `/api/health` and verify `ordersEnabled: false`.
- [ ] Add a test fixture and test one football baseline prediction.
- [ ] Confirm hourly Cron Trigger is enabled and scheduled slots are idempotent.

## Before real personal use

- Implement secure authentication/authorization beyond the prototype password secret.
- Add a session-token refresh workflow and verify Betfair's current terms and delayed-data entitlements.
- Implement approved data adapters and validate data licensing.
- Add robust result verification and outcome settlement.
- Add test coverage, walk-forward validation, calibration, model registry and rollback.
- Implement cricket ball-by-ball ingestion and separate Test/ODI/T20 simulation engines.
- Implement football xG, team strength, injuries/news and market-specific corners/cards models.
- Add backups, monitoring, rate limits, CSP, dependency scanning and audit review.

**Never commit credentials.** Use Cloudflare Worker secrets. Do not paste credentials into GitHub issues, chat, source code, or screenshots.
