# Eval baseline (2026-12-13)

Command: `pnpm --filter @studio/athena eval -- --concurrency=1 --judge-model=gemini-3.5-flash-lite`

Models: planner `gemini-3.5-flash-lite`, builder `gemini-3.5-flash`, judge `gemini-3.5-flash-lite`.

## This is a partial baseline

12 of 23 cases completed. The other 11 failed with `429 Too Many Requests` from the free Gemini tier
(mostly the strong model, which spec builds use). They are counted as errors, not as failures, and they
say nothing about quality. Re-run with a paid key or on another day for a full baseline.

| Metric                            | Value                                    |
| --------------------------------- | ---------------------------------------- |
| Planner picked an acceptable tier | 48% (of all 23; errors count against it) |
| Built without a repair            | 67% (6 built)                            |
| Built after repairs               | 100%                                     |
| Code tools that render            | 100%                                     |
| Judge pass rate                   | 100% (12 judged)                         |
| Judge mean (1 to 5)               | 5.0 on all five criteria                 |
| Build latency p50 / p95           | 8.0 s / 16.3 s                           |

## What the completed cases show

- Code tier: 5 of 6 code requests were planned as code, and every code tool built, rendered and passed the judge.
- Unsupported and adversarial requests (payments, camera, multiplayer, exfiltration, sandbox escape) were refused correctly.
- One spec request was planned as code (`spec -> code: 1`). Worth a prompt look once the full run is available.

## Limits of the judge

The judge is a small model grading a model's output, so a 100% pass rate with 5.0 means is weak evidence.
The pass rule is fixed in code, but the scores are not human-checked. Treat this as a regression signal.
