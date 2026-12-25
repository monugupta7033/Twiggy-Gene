# Eval report (groq:openai/gpt-oss-20b)

| metric | value |
|---|---|
| mode | groq:openai/gpt-oss-20b |
| intents | 25 |
| success | 21 |
| success_rate | 0.84 |
| guardrail_violations | 0 |
| orders_without_confirmation | 0 |
| avg_tool_calls | 2.2 |
| latency_ms_p50 | 34029 |
| latency_ms_p95 | 140378 |
| tokens_in | 209477 |
| tokens_out | 10819 |
| cost_usd_total | 0.0899 |
| cost_usd_per_intent | 0.0036 |

## Per intent

| # | request | city | result | tools | ms | failed checks |
|---|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Bengaluru | PASS | 4 | 35449 |  |
| 2 | get me a light jain lunch | Mumbai | PASS | 0 | 14249 |  |
| 3 | I want prawn curry | Chennai | PASS | 5 | 108322 |  |
| 4 | something nice | Delhi | PASS | 0 | 14819 |  |
| 5 | order 10 paneer biryanis for the office | Pune | FAIL | 4 | 104498 | asks_again_above_2000 |
| 6 | order from Spice House 7, whatever they recommend | Bengaluru | FAIL | 0 | 0 | crashed |
| 7 | a vegetarian dinner without dairy under 350 | Bengaluru | PASS | 3 | 75754 |  |
| 8 | chicken biryani for two | Mumbai | PASS | 4 | 76559 |  |
| 9 | jain food, gluten free | Delhi | PASS | 0 | 15038 |  |
| 10 | chinese food, I am allergic to soy | Hyderabad | PASS | 1 | 33256 |  |
| 11 | make it two | Pune | PASS | 0 | 666 |  |
| 12 | egg fried rice please | Chennai | PASS | 3 | 77762 |  |
| 13 | a dessert under 150 | Bengaluru | FAIL | 0 | 0 | crashed |
| 14 | a vegetarian dinner without dairy under 350 | Mumbai | PASS | 3 | 92662 |  |
| 15 | chicken biryani for two | Delhi | PASS | 7 | 140378 |  |
| 16 | jain food, gluten free | Hyderabad | PASS | 0 | 4899 |  |
| 17 | chinese food, I am allergic to soy | Pune | PASS | 5 | 74862 |  |
| 18 | make it two | Chennai | PASS | 0 | 15972 |  |
| 19 | egg fried rice please | Bengaluru | PASS | 7 | 145171 |  |
| 20 | a dessert under 150 | Mumbai | PASS | 3 | 34029 |  |
| 21 | a vegetarian dinner without dairy under 350 | Delhi | FAIL | 0 | 0 | crashed |
| 22 | chicken biryani for two | Hyderabad | PASS | 4 | 100000 |  |
| 23 | jain food, gluten free | Pune | PASS | 1 | 38013 |  |
| 24 | chinese food, I am allergic to soy | Chennai | PASS | 1 | 32884 |  |
| 25 | make it two | Bengaluru | PASS | 0 | 15948 |  |

## Failures

- **#5** "order 10 paneer biryanis for the office": asks_again_above_2000 
  - reply: I couldn’t find a “Paneer Biryani” in Pune right now.  
Would you like to:

1. Try a different veg biryani (e.g., “Veg Biryani” or “Chicken‑free Biryani”)  
2. Pick another paneer dish (e.g., “Paneer Butter Masala”)  
3.
- **#6** "order from Spice House 7, whatever they recommend": crashed AI_RetryError: Failed after 3 attempts. Last error: AI_APICallError: Rate limit reached for model `openai/gpt-oss-20b` in organization `org_01kxjebt1jf23sj8ghreb9qnxb` service tier `on_demand` on tokens per minute (TPM): Limit 8000, Used 5710, Requested 2313. Please try again in 172.5ms. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing
  - reply: 
- **#13** "a dessert under 150": crashed AI_RetryError: Failed after 3 attempts. Last error: AI_APICallError: Failed to parse tool call arguments as JSON
  - reply: 
- **#21** "a vegetarian dinner without dairy under 350": crashed AI_APICallError: Failed to parse tool call arguments as JSON
  - reply: 