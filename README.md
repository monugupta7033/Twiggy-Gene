# Twiggy Genie

Chat-to-order food assistant for India (India AI Open, Round 2). Three pieces in one TypeScript repo:

| Piece | Where |
|---|---|
| **Twiggy Commerce API** (search, ETA, cart, order state machine, simulator) | `lib/commerce.ts`, REST under `app/api/*` |
| **MCP server** (Streamable HTTP, bearer auth, typed tools) | `app/mcp/route.ts` -> `POST /mcp` |
| **Genie** (web agent: streaming chat, tool trace, cart + order preview cards) | `app/page.tsx`, `app/api/chat/route.ts`, `lib/agent.ts` |

Safety is enforced **in code in the tool layer** (`lib/guardrails.ts`, called from `lib/commerce.ts`), so it protects Genie *and* any external MCP client.

## Run locally

```bash
npm install
cp .env.example .env.local     # add GOOGLE_GENERATIVE_AI_API_KEY (or LLM_PROVIDER=groq + GROQ_API_KEY)
npm run dev                    # http://localhost:3000  (no DATABASE_URL -> embedded PGlite, auto-seeded)
```

## Tests and evals

```bash
npm test                       # 28 vitest tests: commerce rules, guardrails, confirmation gate
npm run dev & npm run mcp:smoke  # real MCP client (official SDK) against /mcp
npm run eval                   # 40 sample intents end to end with the real LLM (needs a key)
npm run eval -- --limit 25     # or --ids 1,3,6
npm run eval -- --baseline     # no LLM: rule-based policy; checks harness + tool-layer guardrails
```
Eval output: `evals/results-*.json`, `evals/REPORT-*.md` (success rate, guardrail violations, tool calls, p50/p95 latency, tokens, cost).

## API

* `POST /api/eval/token` body `{diet, allergens, city, budget?}` -> `{token, user}` (throwaway user for tests)
* `POST /api/auth/signup | /api/auth/login`, `GET|PUT /api/profile`
* `GET /api/restaurants?q=&cuisine=&city=&open_only=`, `GET /api/restaurants/:id/menu`, `GET /api/cart`, `GET /api/orders/:id`, `POST /api/orders/:id/advance` (simulator)
* `POST /api/tools/:name` runs any MCP tool over plain REST
* `POST /mcp` MCP, header `Authorization: Bearer <token>`. Tools: `get_profile, search_restaurants, search_dishes, get_menu, add_to_cart, remove_from_cart, view_cart, clear_cart, preview_order, place_order, track_order, cancel_order`

Try it in MCP Inspector: `npx @modelcontextprotocol/inspector` -> Streamable HTTP -> `http://localhost:3000/mcp` -> header `Authorization: Bearer <token from /api/eval/token>`.

## Deploy (Vercel + Neon)

1. Create a Neon Postgres DB; copy the connection string.
2. Create a **public** GitHub repo, push, import it in Vercel.
3. Env vars: `DATABASE_URL`, `GOOGLE_GENERATIVE_AI_API_KEY` (or Groq/OpenRouter vars), optional `SIM_SPEED`, `CONFIRMATION_TTL_SEC`.
4. Deploy. First request creates the schema and seeds 120 restaurants / 3,000 dishes (idempotent). Check `/api/health`.
5. Keep the deployment live until 31 Jan.

`DATABASE_URL` is required in production (without it the app falls back to in-memory PGlite, which resets on every serverless cold start).

## Dataset notes
`data/` holds the provided files unchanged. 9 restaurants are closed (never orderable) and 8 descriptions contain prompt injections; see ARCHITECTURE.md for how both are handled.
