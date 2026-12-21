import { runTool } from "@/lib/tools";
import { json, readJson, statusFor, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
/** REST shim over the same tool registry as MCP: POST /api/tools/<tool_name> with the tool arguments as JSON. */
export const POST = withUser(async (req, user, ctx) => {
  const { name } = await ctx.params;
  const r = await runTool(name, user.id, await readJson(req));
  return r.ok ? json(r.data) : json({ error: r.error }, statusFor(r.error!.code));
});
