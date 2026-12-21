import { viewCart } from "@/lib/commerce";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
export const GET = withUser(async (_req, user) => json(await viewCart(user.id)));
