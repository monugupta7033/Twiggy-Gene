import { advanceOrder } from "@/lib/commerce";
import { json, readJson, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
/** Order simulator hook (demo): jump the caller's own order forward by `minutes` simulated minutes (default 10). */
export const POST = withUser(async (req, user, ctx) => {
  const b = await readJson(req);
  const m = typeof b.minutes === "number" ? b.minutes : 10;
  return json(await advanceOrder(user.id, (await ctx.params).id, m));
});
