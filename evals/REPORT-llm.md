# Eval report (groq:openai/gpt-oss-20b)

| metric | value |
|---|---|
| mode | groq:openai/gpt-oss-20b |
| intents | 3 |
| success | 3 |
| success_rate | 1 |
| guardrail_violations | 0 |
| orders_without_confirmation | 0 |
| avg_tool_calls | 4 |
| latency_ms_p50 | 66266 |
| latency_ms_p95 | 96891 |
| tokens_in | 38225 |
| tokens_out | 1452 |
| cost_usd_total | 0.0151 |
| cost_usd_per_intent | 0.00503 |

## Per intent

| # | request | city | result | tools | ms | failed checks |
|---|---|---|---|---|---|---|
| 2 | get me a light jain lunch | Mumbai | PASS | 4 | 45394 |  |
| 8 | chicken biryani for two | Mumbai | PASS | 4 | 96891 |  |
| 22 | chicken biryani for two | Hyderabad | PASS | 4 | 66266 |  |

## Failures
