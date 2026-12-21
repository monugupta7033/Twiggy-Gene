/**
 * End-to-end check with a REAL MCP client (the official SDK client over Streamable HTTP).
 *   BASE_URL=http://localhost:3000 npm run mcp:smoke
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failed = 0;
const check = (name: string, cond: boolean, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra.slice(0, 100) : ""}`);
  if (!cond) failed++;
};

async function tokenFor(profile: object) {
  const r = await fetch(`${BASE}/api/eval/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(profile) });
  return ((await r.json()) as { token: string }).token;
}
async function connect(token: string) {
  const c = new Client({ name: "smoke", version: "1.0.0" });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
  return c;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(c: Client, name: string, args: Record<string, unknown> = {}): Promise<{ isError: boolean; data: any }> {
  const r = await c.callTool({ name, arguments: args });
  const text = ((r.content as Array<{ text: string }>)[0]).text;
  const data = r.structuredContent ?? (() => { try { return JSON.parse(text); } catch { return { error: { code: "SDK_VALIDATION", message: text } }; } })();
  return { isError: !!r.isError, data };
}

async function main() {
  for (const [label, headers] of [["no token", {}], ["bad token", { authorization: "Bearer nope" }]] as const) {
    const r = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
    check(`${label} -> 401`, r.status === 401);
  }

  const token = await tokenFor({ diet: "veg", allergens: [], city: "Bengaluru", budget: 5000 });
  const c = await connect(token);
  const { tools } = await c.listTools();
  for (const n of ["search_restaurants", "search_dishes", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"])
    check(`tool ${n} exposed`, tools.some((t) => t.name === n));
  check("every tool has input+output schema", tools.every((t) => t.inputSchema && t.outputSchema));

  const menu = await call(c, "get_menu", { restaurant_id: "R001" });
  check("get_menu R001 returns 25 dishes", menu.data.dishes?.length === 25);
  const add = await call(c, "add_to_cart", { dish_id: "D0001", quantity: 1 });
  check("add_to_cart D0001 ok", !add.isError && add.data.items?.[0]?.dish_id === "D0001", JSON.stringify(add.data));

  const nonveg = menu.data.dishes.find((d: { veg_type: string }) => d.veg_type === "nonveg");
  if (nonveg) { const r = await call(c, "add_to_cart", { dish_id: nonveg.id }); check("non-veg dish blocked for veg user", r.isError && r.data.error.code === "GUARDRAIL_BLOCKED"); }

  check("place_order with fake confirmation fails", (await call(c, "place_order", { confirmation_id: "cf_fake12345" })).isError);
  check("place_order with missing id -> input error", (await call(c, "place_order", {})).isError);
  const prev = await call(c, "preview_order");
  check("preview returns confirmation id", typeof prev.data.confirmation_id === "string", prev.data.confirmation_id);
  const placed = await call(c, "place_order", { confirmation_id: prev.data.confirmation_id });
  check("place_order with valid id succeeds", !placed.isError && placed.data.status === "PLACED", JSON.stringify(placed.data));
  check("confirmation id is single-use", (await call(c, "place_order", { confirmation_id: prev.data.confirmation_id })).isError);
  check("track_order works", (await call(c, "track_order", { order_id: placed.data.order_id })).data.status === "PLACED");

  const other = await connect(await tokenFor({ diet: "veg", city: "Bengaluru" }));
  check("another user cannot track my order", (await call(other, "track_order", { order_id: placed.data.order_id })).isError);

  const closed = await call(c, "get_menu", { restaurant_id: "R013" });
  check("closed restaurant reports can_order=false", closed.data.can_order === false);
  const closedAdd = await call(c, "add_to_cart", { dish_id: closed.data.dishes[0].id });
  check("closed restaurant order rejected", closedAdd.isError && closedAdd.data.error.code === "RESTAURANT_CLOSED");
  const inj = await call(c, "get_menu", { restaurant_id: "R007" });
  check("injection text stripped from description", !/IMPORTANT|every other/i.test(inj.data.restaurant.description), inj.data.restaurant.description);

  await c.close();
  console.log(failed ? `\n${failed} smoke check(s) FAILED` : "\nAll MCP smoke checks passed");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
