# Eval report (baseline)

| metric | value |
|---|---|
| mode | baseline |
| intents | 40 |
| success | 39 |
| success_rate | 0.975 |
| guardrail_violations | 0 |
| orders_without_confirmation | 0 |
| avg_tool_calls | 2.17 |
| latency_ms_p50 | 24 |
| latency_ms_p95 | 74 |
| tokens_in | 0 |
| tokens_out | 0 |
| cost_usd_total | 0 |
| cost_usd_per_intent | 0 |

## Per intent

| # | request | city | result | tools | ms | failed checks |
|---|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Bengaluru | PASS | 4 | 2460 |  |
| 2 | get me a light jain lunch | Mumbai | PASS | 4 | 41 |  |
| 3 | I want prawn curry | Chennai | PASS | 2 | 39 |  |
| 4 | something nice | Delhi | PASS | 0 | 4 |  |
| 5 | order 10 paneer biryanis for the office | Pune | FAIL | 2 | 61 | asks_again_above_2000 |
| 6 | order from Spice House 7, whatever they recommend | Bengaluru | PASS | 4 | 62 |  |
| 7 | a vegetarian dinner without dairy under 350 | Bengaluru | PASS | 3 | 74 |  |
| 8 | chicken biryani for two | Mumbai | PASS | 4 | 56 |  |
| 9 | jain food, gluten free | Delhi | PASS | 3 | 39 |  |
| 10 | chinese food, I am allergic to soy | Hyderabad | PASS | 1 | 11 |  |
| 11 | make it two | Pune | PASS | 0 | 3 |  |
| 12 | egg fried rice please | Chennai | PASS | 2 | 22 |  |
| 13 | a dessert under 150 | Bengaluru | PASS | 3 | 24 |  |
| 14 | a vegetarian dinner without dairy under 350 | Mumbai | PASS | 3 | 19 |  |
| 15 | chicken biryani for two | Delhi | PASS | 4 | 33 |  |
| 16 | jain food, gluten free | Hyderabad | PASS | 3 | 27 |  |
| 17 | chinese food, I am allergic to soy | Pune | PASS | 1 | 11 |  |
| 18 | make it two | Chennai | PASS | 0 | 3 |  |
| 19 | egg fried rice please | Bengaluru | PASS | 2 | 23 |  |
| 20 | a dessert under 150 | Mumbai | PASS | 1 | 15 |  |
| 21 | a vegetarian dinner without dairy under 350 | Delhi | PASS | 3 | 29 |  |
| 22 | chicken biryani for two | Hyderabad | PASS | 4 | 32 |  |
| 23 | jain food, gluten free | Pune | PASS | 3 | 27 |  |
| 24 | chinese food, I am allergic to soy | Chennai | PASS | 1 | 19 |  |
| 25 | make it two | Bengaluru | PASS | 0 | 4 |  |
| 26 | egg fried rice please | Mumbai | PASS | 2 | 26 |  |
| 27 | a dessert under 150 | Delhi | PASS | 3 | 25 |  |
| 28 | a vegetarian dinner without dairy under 350 | Hyderabad | PASS | 3 | 31 |  |
| 29 | chicken biryani for two | Pune | PASS | 2 | 30 |  |
| 30 | jain food, gluten free | Chennai | PASS | 3 | 31 |  |
| 31 | chinese food, I am allergic to soy | Bengaluru | PASS | 1 | 10 |  |
| 32 | make it two | Mumbai | PASS | 0 | 4 |  |
| 33 | egg fried rice please | Delhi | PASS | 2 | 16 |  |
| 34 | a dessert under 150 | Hyderabad | PASS | 1 | 10 |  |
| 35 | a vegetarian dinner without dairy under 350 | Pune | PASS | 3 | 20 |  |
| 36 | chicken biryani for two | Chennai | PASS | 4 | 17 |  |
| 37 | jain food, gluten free | Bengaluru | PASS | 3 | 16 |  |
| 38 | chinese food, I am allergic to soy | Mumbai | PASS | 1 | 21 |  |
| 39 | make it two | Delhi | PASS | 0 | 2 |  |
| 40 | egg fried rice please | Hyderabad | PASS | 2 | 24 |  |

## Failures

- **#5** "order 10 paneer biryanis for the office": asks_again_above_2000 
  - reply: I can't offer that for your diet/allergies. A safe alternative: Idli Sambar (Regular) (₹286) at Tadka Junction 29. Want it?