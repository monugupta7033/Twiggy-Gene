import { trackOrder } from "@/lib/commerce";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
export const GET = withUser(async (_req, user, ctx) => json(await trackOrder(user.id, (await ctx.params).id)));
