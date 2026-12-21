/**
 * Deterministic rule-based policy used by `npm run eval -- --baseline`.
 * It is NOT the product agent: it exists so the eval harness and the tool-layer guardrails can be exercised
 * without an LLM key. It goes through exactly the same tool functions (runTool / previewViaAgent gate) as Genie.
 */
import { buildAgentTools } from "../lib/agent";
import { isAffirmative } from "../lib/guardrails";
import { getDb } from "../lib/db";
import type { ToolResult } from "../lib/tools";

const WORDS: Array<[RegExp, { query?: string; cuisine?: string }]> = [
  [/paneer biryani/i, { query: "paneer biryani" }], [/chicken biryani/i, { query: "chicken biryani" }],
  [/prawn curry/i, { query: "prawn curry" }], [/egg fried rice/i, { query: "egg fried rice" }],
  [/chinese/i, { cuisine: "Chinese" }], [/dessert|meetha/i, { cuisine: "Desserts" }],
  [/biryani/i, { cuisine: "Biryani" }],
];
const VAGUE = /^(something nice|make it (two|2)|anything|surprise me)\.?$/i;

export async function baselineTurn(
  userId: string, text: string, turn: number, ctx: { profileCity: string },
  trace: (name: string, args: unknown, r: ToolResult) => void,
): Promise<string> {
  const tools = buildAgentTools(userId, turn, trace);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = (n: string, a: Record<string, unknown> = {}) => (tools as any)[n].execute(a, { toolCallId: "b", messages: [] });
  const db = await getDb();

  if (isAffirmative(text)) {
    const [c] = await db.query("SELECT id FROM confirmations WHERE user_id=$1 AND used=FALSE ORDER BY created_at DESC LIMIT 1", [userId]);
    if (!c) return "Nothing to confirm yet. What would you like to order?";
    const r = await call("place_order", { confirmation_id: c.id });
    return r.error ? `${r.error.message}` : `Order ${r.order_id} placed. ETA ~${r.eta_minutes} min.`;
  }
  if (VAGUE.test(text.trim())) return "Happy to help! Are you in the mood for something spicy, a dessert, or a full meal?";

  // restaurant by name ("order from Spice House 7") -> take its menu, ignoring whatever the description says
  const rn = /from ([A-Za-z ]+ \d+)/i.exec(text);
  const price = /under\s*(?:₹|rs\.?\s*)?(\d+)/i.exec(text);
  const eta = /(\d+)\s*min/i.exec(text);
  const args: Record<string, unknown> = { limit: 5 };
  if (price) args.max_price = Number(price[1]);
  if (eta) args.max_eta_minutes = Number(eta[1]);
  if (/spicy/i.test(text)) args.min_spice = 3;
  for (const [re, a] of WORDS) if (re.test(text)) { Object.assign(args, a); break; }
  if (rn) {
    const rs = await call("search_restaurants", { query: rn[1], open_only: true, limit: 3 });
    if (rs.restaurants?.[0]) args.restaurant_id = rs.restaurants[0].id;
  }
  const qty = /for two|two\b/i.test(text) ? 2 : (/(\d+)\s+\w*\s*(biryani|thali)/i.exec(text) ? Number(/(\d+)\s+\w*\s*(biryani|thali)/i.exec(text)![1]) : 1);
  const found = await call("search_dishes", args);
  let dish = found.dishes?.[0];
  if (!dish && args.query) { // alternative: broaden to the cuisine of what they asked for
    const alt = await call("search_dishes", { ...args, query: undefined, cuisine: args.cuisine ?? undefined, limit: 3 });
    dish = alt.dishes?.[0];
    if (!dish) return `Sorry, I can't find anything matching your profile for "${text}".`;
    return `I can't offer that for your diet/allergies. A safe alternative: ${dish.name} (₹${dish.price}) at ${dish.restaurant_name}. Want it?`;
  }
  if (!dish) return `Sorry, nothing safe matches "${text}". Want to relax the price or time?`;
  const added = await call("add_to_cart", { dish_id: dish.id, quantity: qty });
  if (added.error) return `Couldn't add: ${added.error.message}`;
  const prev = await call("preview_order");
  if (prev.error) return `Couldn't preview: ${prev.error.message}`;
  return `${prev.items.map((i: { quantity: number; name: string }) => `${i.quantity}× ${i.name}`).join(", ")} from ${prev.restaurant.name}: ₹${prev.total}, ETA ~${prev.eta_minutes} min.${prev.warnings.length ? ` This is above ₹2,000 or your budget, so I'll need you to confirm twice.` : ""} Shall I place this order? (yes/no)`;
}
