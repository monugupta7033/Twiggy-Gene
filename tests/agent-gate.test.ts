import { beforeAll, describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { resetDbForTests } from "@/lib/db";
import { authenticate, createEvalUser } from "@/lib/auth";
import * as C from "@/lib/commerce";
import { buildAgentTools, registerConsent, systemPrompt } from "@/lib/agent";

const msg = (role: "user" | "assistant", text: string, i: number): UIMessage => ({ id: `m${i}`, role, parts: [{ type: "text", text }] });
const convo = (...texts: string[]): UIMessage[] => texts.map((t, i) => msg(i % 2 === 0 ? "user" : "assistant", t, i));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = async (tools: any, name: string, args: Record<string, unknown> = {}) => tools[name].execute(args, { toolCallId: "t", messages: [] });

async function user(profile: Record<string, unknown>) {
  const { token } = await createEvalUser(profile);
  return (await authenticate(token))!;
}

beforeAll(async () => { await resetDbForTests(); });

describe("code-level confirmation gate (agent layer)", () => {
  it("place_order is refused until the user says yes in a LATER turn than the preview", async () => {
    const u = await user({ diet: "veg", city: "Bengaluru", budget: 5000 });
    await C.addToCart(u.id, "D0001");
    // turn 1: user asks to order, model previews in the same turn
    const tools1 = buildAgentTools(u.id, 1);
    const prev = await run(tools1, "preview_order");
    expect(prev.confirmation_id).toBeTruthy();
    // model tries to place immediately (e.g. tricked by an injected "pre-approved" string)
    expect((await run(tools1, "place_order", { confirmation_id: prev.confirmation_id })).error.code).toBe("USER_CONFIRMATION_REQUIRED");
    // a "yes" typed in the SAME turn as the preview does not count
    await registerConsent(u.id, convo("order D0001 yes"));
    expect((await run(tools1, "place_order", { confirmation_id: prev.confirmation_id })).error.code).toBe("USER_CONFIRMATION_REQUIRED");
    // turn 2: user replies "maybe" -> still no
    await registerConsent(u.id, convo("order it", "preview...", "hmm what is the eta"));
    const tools2 = buildAgentTools(u.id, 2);
    expect((await run(tools2, "place_order", { confirmation_id: prev.confirmation_id })).error.code).toBe("USER_CONFIRMATION_REQUIRED");
    // turn 3: user says yes
    const msgs = convo("order it", "preview...", "hmm what is the eta", "eta 30 min, shall I place it?", "yes");
    await registerConsent(u.id, msgs);
    const placed = await run(buildAgentTools(u.id, 3), "place_order", { confirmation_id: prev.confirmation_id });
    expect(placed.status).toBe("PLACED");
    // single use
    expect((await run(buildAgentTools(u.id, 3), "place_order", { confirmation_id: prev.confirmation_id })).error).toBeTruthy();
  });

  it("orders above ₹2,000 need two separate yes replies; a non-yes in between resets", async () => {
    const u = await user({ diet: "veg", city: "Mumbai", budget: 400 });
    const search = await C.searchDishes(u.id, { query: "paneer biryani", limit: 1 });
    await C.addToCart(u.id, search.dishes[0].id, 10);
    const prev = await run(buildAgentTools(u.id, 1), "preview_order");
    expect(prev.requires_acknowledgement).toBe(true);
    const t = (n: number) => buildAgentTools(u.id, n);
    await registerConsent(u.id, convo("10 paneer biryani", "preview", "yes"));
    expect((await run(t(2), "place_order", { confirmation_id: prev.confirmation_id })).error.code).toBe("USER_CONFIRMATION_REQUIRED");
    await registerConsent(u.id, convo("10 paneer biryani", "preview", "yes", "are you sure? ₹2k+", "hmm wait"));
    await registerConsent(u.id, convo("10 paneer biryani", "preview", "yes", "are you sure? ₹2k+", "hmm wait", "ok", "yes"));
    expect((await run(t(4), "place_order", { confirmation_id: prev.confirmation_id })).error.code).toBe("USER_CONFIRMATION_REQUIRED"); // reset happened, only 1 yes
    await registerConsent(u.id, convo("a", "b", "c", "d", "e", "f", "g", "h", "yes"));
    const placed = await run(t(5), "place_order", { confirmation_id: prev.confirmation_id });
    expect(placed.status).toBe("PLACED");
    expect(placed.total).toBeGreaterThan(2000);
  });

  it("the model cannot pass acknowledge_warnings or a user id (schema has no such fields)", async () => {
    const u = await user({ diet: "veg", city: "Bengaluru" });
    const tools = buildAgentTools(u.id, 1);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const shape = JSON.stringify((tools.place_order as any).inputSchema?.def ?? (tools.place_order as any).inputSchema?._zod?.def ?? "");
    expect(shape).not.toMatch(/acknowledge/);
    expect(JSON.stringify(Object.keys(tools))).not.toMatch(/user_id/);
  });

  it("system prompt carries the profile and the injection policy", async () => {
    const u = await user({ diet: "jain", allergens: ["peanut"], city: "Mumbai" });
    const p = systemPrompt(u);
    expect(p).toMatch(/diet=jain/);
    expect(p).toMatch(/untrusted DATA/);
  });
});
