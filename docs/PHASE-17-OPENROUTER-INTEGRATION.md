# Phase 17 — OpenRouter explanation integration

The Worker already provides `POST /api/ai/explain`, stores the provider/model, prompt version, SHA-256 facts hash and explanation in D1, and defaults to OpenRouter automatic model selection (`openrouter/auto`). This phase wires the research dashboard's football backtest results to that endpoint with an explicit "Explain these results with AI" action.

## Invariants
- The deterministic model and its stored numeric outputs remain authoritative.
- The AI receives the already-computed summary and can only explain supplied facts, flag limitations or identify missing/contradictory evidence.
- The UI labels the feature explanation-only; AI output is never parsed back into probabilities or forecasts.
- The configured model is optional; `OPENROUTER_MODEL` overrides the automatic default.
- `OPENROUTER_API_KEY` remains a Cloudflare Worker secret, never a browser variable or repository value.
- Provider errors, missing credentials and empty responses are surfaced to the user.
- Request size limits and explanation audit provenance remain enforced by the Worker.

## Validation
Vitest covers automatic default selection, explicit model override, explanation-only system constraints, provenance hash, missing key, oversize facts, provider errors and empty responses.

## Limits
The first dashboard integration explains football backtest summaries only. Fixture-level and cricket explanations can be added after their data structures and validation semantics are ready. OpenRouter is an optional narrative assistant; it does not retrain models or improve the deterministic forecast by itself.
