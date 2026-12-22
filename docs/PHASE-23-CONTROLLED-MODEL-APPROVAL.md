# Phase 23 — Controlled model approval

## Scope
Adds a protected, explicit approval operation for model registry governance. It does not automatically promote candidates and does not change runtime model routing.

## Endpoint
`POST /api/admin/models/approve` requires `Authorization: Bearer <INGESTION_TOKEN>`.

Example body:
```json
{"model_version":"candidate-v2","baseline_version":"baseline-v1","sport":"CRICKET","market":"CRICKET_MATCH_WIN"}
```

Approval is refused unless:
- the candidate is registered in `model_registry` with status `CANDIDATE`;
- sport and market family match exactly;
- a stored validation run exists for that exact candidate, baseline, sport and market;
- the candidate beat the baseline on both Brier score and log loss;
- at least 100 paired verified fixtures were evaluated.

On approval, previously approved registry entries for the same sport/market family are marked `RETIRED`, the candidate becomes `APPROVED`, and an audit-log entry records the evidence. The operation is an explicit operator decision, not an automated learning action.

## Important limitation
The model registry is currently governance metadata. Approval does **not** switch the forecast engine to the approved version, retrain parameters, deploy code, or change scheduled forecasts. Runtime routing remains unchanged until a separate, tested model-routing implementation exists. Rollback likewise requires a new candidate/validation/approval cycle; retired models are not silently reactivated.

## Tests
Pure eligibility tests cover validation wins, minimum sample size, exact candidate/baseline matching, sport/market matching and candidate status.
