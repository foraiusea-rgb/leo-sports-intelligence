# Phase 18 — Production security and operations

## Worker-side enforcement
- Every `/api/*` route except the minimal `GET /api/health` probe requires a valid Cloudflare Access JWT in `Cf-Access-Jwt-Assertion`.
- The Worker verifies RS256 signature against Cloudflare Access signing keys, issuer, configured audience, expiry and not-before. Missing configuration, missing token, invalid token or key-fetch failure denies access.
- Signing keys are cached in the Worker isolate for five minutes.
- JSON and static asset responses set no-store (API), nosniff, frame-deny, no-referrer and restrictive permissions headers.
- Unexpected API exceptions return a generic message rather than echoing exception details.
- Existing operator endpoints continue to require `INGESTION_TOKEN` in addition to the Access layer where previously enforced. Never send this token to browser code.

## Required Cloudflare configuration before deployment
1. Create a Cloudflare Zero Trust Access self-hosted application for the complete Worker hostname `leo-sports-intelligence.foraiusea.workers.dev` (or the custom domain when added). Apply a deny-by-default policy and allow only the intended account/email identities. Protect both HTML/assets and APIs at the edge; the Worker JWT check is defence in depth, not a replacement for the edge policy.
2. Copy the Access application's team domain (hostname only, e.g. `your-team.cloudflareaccess.com`) to Worker secret/variable `ACCESS_TEAM_DOMAIN`.
3. Copy that Access application's exact Application Audience (AUD) tag to Worker secret/variable `ACCESS_AUD`.
4. Keep `INGESTION_TOKEN`, `BETFAIR_APP_KEY`, `BETFAIR_SESSION_TOKEN` and `OPENROUTER_API_KEY` as Worker secrets. Never place secrets in D1, frontend build variables, GitHub commits or screenshots.
5. Apply the full outstanding D1 migration chain in order using Wrangler migrations. Check `wrangler d1 migrations list leo-sports-intelligence` first; do not blindly rerun already-applied SQL. Confirm migration 0002 through 0009 are present, including 0006–0009. Preserve the manually applied Phase 10 index and any migration already recorded.
6. Deploy from the merged main branch. Confirm `GET /api/health` returns the research-only health payload, while unauthenticated requests to `/api/fixtures`, `/api/results`, `/api/admin/*`, `/api/betfair/*` and all other non-health API paths return 401. Confirm an authorized Access session can load the dashboard and API data.

## Rate limiting and abuse controls (Cloudflare dashboard)
Create rate limiting rules for the Worker hostname:
- Authentication/API general: limit bursty requests per IP/session; return 429 or managed challenge. Tune limits against actual dashboard polling and scheduled operations.
- Expensive analysis routes: separately limit `POST /api/backtest/football`, `POST /api/football/advanced-analyse`, `POST /api/cricket/advanced-analyse`, `POST /api/cricket/analyse` and `POST /api/ai/explain`.
- Admin and ingestion routes: strict limits and Access allow-list; keep bearer-token authentication as a second factor.
Do not rate-limit scheduled Worker events as if they were inbound requests. Cloudflare plan availability and rule syntax vary; verify controls in the account.

## Backups, recovery and monitoring
- Enable D1 point-in-time recovery / scheduled exports where available on the account; periodically export D1 and verify restore into a separate test database.
- Enable R2 object versioning/retention or scheduled inventory/export where supported; keep a second copy of raw source archives.
- Document restore order: create D1, apply migrations, restore SQL data, restore R2 objects, deploy Worker, validate counts and health.
- Alert on Worker exceptions, D1 errors, failed ingestion, source-health consecutive failures, missing scheduled slots and Betfair/OpenRouter provider failures.
- Record a release SHA and migration list for every deployment.

## Security and research invariants
- No order placement or real-money wagering endpoints are introduced.
- Keep the health probe minimal; do not expose credentials, database rows or stack traces.
- The Access JWT audience is application-specific; a valid JWT for another Access application must fail.
- Cloudflare dashboard configuration, production credentials, rate-limit rules, backups and successful deployment cannot be verified from GitHub CI. The account owner must complete and test those operational steps.


## Release validation
The GitHub Actions workflow runs the TypeScript build, model tests and historical import-runner checks. A successful CI run does not configure Cloudflare Access, secrets, rate limits, backups or production deployment; these are account-level operator steps.

Validation note: JWT tests generate a local RSA key pair and exercise signed-token acceptance plus audience/expiry rejection without requiring production credentials.

The test suite must pass before this pull request is merged.

JWT signature bytes are encoded using a base64url-safe transformation in the test helper.
