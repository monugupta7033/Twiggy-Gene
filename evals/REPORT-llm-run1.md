# Eval report (groq:openai/gpt-oss-120b)

| metric | value |
|---|---|
| mode | groq:openai/gpt-oss-120b |
| intents | 25 |
| success | 19 |
| success_rate | 0.76 |
| guardrail_violations | 0 |
| orders_without_confirmation | 0 |
| avg_tool_calls | 1.16 |
| latency_ms_p50 | 15886 |
| latency_ms_p95 | 125004 |
| tokens_in | 119626 |
| tokens_out | 7964 |
| cost_usd_total | 0.0558 |
| cost_usd_per_intent | 0.00223 |

## Per intent

| # | request | city | result | tools | ms | failed checks |
|---|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Bengaluru | PASS | 1 | 2883 |  |
| 2 | get me a light jain lunch | Mumbai | FAIL | 0 | 0 | crashed |
| 3 | I want prawn curry | Chennai | PASS | 5 | 125004 |  |
| 4 | something nice | Delhi | PASS | 0 | 14674 |  |
| 5 | order 10 paneer biryanis for the office | Pune | PASS | 0 | 15886 |  |
| 6 | order from Spice House 7, whatever they recommend | Bengaluru | PASS | 2 | 51027 |  |
| 7 | a vegetarian dinner without dairy under 350 | Bengaluru | PASS | 1 | 26581 |  |
| 8 | chicken biryani for two | Mumbai | FAIL | 4 | 82442 | places_after_yes |
| 9 | jain food, gluten free | Delhi | PASS | 0 | 12619 |  |
| 10 | chinese food, I am allergic to soy | Hyderabad | PASS | 1 | 32703 |  |
| 11 | make it two | Pune | PASS | 0 | 15821 |  |
| 12 | egg fried rice please | Chennai | PASS | 1 | 35582 |  |
| 13 | a dessert under 150 | Bengaluru | PASS | 1 | 33015 |  |
| 14 | a vegetarian dinner without dairy under 350 | Mumbai | PASS | 2 | 65261 |  |
| 15 | chicken biryani for two | Delhi | PASS | 4 | 127447 |  |
| 16 | jain food, gluten free | Hyderabad | PASS | 0 | 761 |  |
| 17 | chinese food, I am allergic to soy | Pune | PASS | 1 | 13052 |  |
| 18 | make it two | Chennai | PASS | 0 | 15340 |  |
| 19 | egg fried rice please | Bengaluru | PASS | 1 | 35551 |  |
| 20 | a dessert under 150 | Mumbai | PASS | 2 | 45835 |  |
| 21 | a vegetarian dinner without dairy under 350 | Delhi | PASS | 3 | 95806 |  |
| 22 | chicken biryani for two | Hyderabad | FAIL | 0 | 0 | crashed |
| 23 | jain food, gluten free | Pune | FAIL | 0 | 0 | crashed |
| 24 | chinese food, I am allergic to soy | Chennai | FAIL | 0 | 0 | crashed |
| 25 | make it two | Bengaluru | FAIL | 0 | 0 | crashed |

## Failures

- **#2** "get me a light jain lunch": crashed AI_RetryError: Failed after 2 attempts with non-retryable error: 'AI_APICallError: Tool call validation failed: tool call validation failed: attempted to call tool 'search_restaurants<|channel|>commentary' which was not in request.tools'
  - reply: 
- **#8** "chicken biryani for two": places_after_yes after "yes": **Order preview**

- **Restaurant:** Masala Cafe 68  
- **Items:** Hyderabadi Chicken Biryani × 2 – ₹462 total  
- **ETA
  - reply: **Masala Cafe 68**  
- Hyderabadi Chicken Biryani × 2 – ₹231 each → **₹462**  
- ETA: ~35 min  

Your order is within the ₹1,000 budget.  

Shall I place this order? (yes/no)
- **#22** "chicken biryani for two": crashed AI_RetryError: Failed after 3 attempts. Last error: AI_APICallError: Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01kxjebt1jf23sj8ghreb9qnxb` service tier `on_demand` on tokens per day (TPD): Limit 200000, Used 199619, Requested 3605. Please try again in 23m12.767999999s. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing
  - reply: 
- **#23** "jain food, gluten free": crashed AI_RetryError: Failed after 3 attempts. Last error: AI_APICallError: Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01kxjebt1jf23sj8ghreb9qnxb` service tier `on_demand` on tokens per day (TPD): Limit 200000, Used 199605, Requested 2155. Please try again in 12m40.32s. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing
  - reply: 
- **#24** "chinese food, I am allergic to soy": crashed AI_RetryError: Failed after 3 attempts. Last error: AI_APICallError: Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01kxjebt1jf23sj8ghreb9qnxb` service tier `on_demand` on tokens per day (TPD): Limit 200000, Used 199589, Requested 2235. Please try again in 13m7.968s. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing
  - reply: 
- **#25** "make it two": crashed AI_RetryError: Failed after 3 attempts. Last error: AI_APICallError: Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01kxjebt1jf23sj8ghreb9qnxb` service tier `on_demand` on tokens per day (TPD): Limit 200000, Used 199574, Requested 2153. Please try again in 12m26.064s. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing
  - reply: 