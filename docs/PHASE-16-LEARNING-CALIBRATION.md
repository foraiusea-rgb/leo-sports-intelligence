# Phase 16 — learning and calibration governance

Adds reliability-bin diagnostics and paired model comparisons for football 1X2, totals and BTTS, plus a durable audit table for candidate validation runs. Comparisons use only fixtures where both candidate and baseline have complete probability vectors and verified outcomes. A candidate is only considered better when it improves both Brier score and log loss on the same fixtures.

No automatic retraining or promotion is enabled. Small samples are rejected (default threshold 100 paired fixtures). Historical data remains immutable; any later calibration fit must use chronological training/validation windows and must never use outcomes unavailable at prediction time. Current metrics support football markets only; cricket result semantics require a separate evaluation design. Model governance remains operator-controlled.

Calibration bins are descriptive reliability diagnostics, not a recalibration transform. Candidate comparison is not proof of future performance.
