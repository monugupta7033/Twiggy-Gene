import { searchRestaurants } from "@/lib/commerce";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
export const GET = withUser(async (req, user) => {
  const u = new URL(req.url).searchParams;
  return json(await searchRestaurants(user.id, {
    query: u.get("q") ?? undefined, cuisine: u.get("cuisine") ?? undefined, city: u.get("city") ?? undefined,
    open_only: u.get("open_only") === "true", limit: u.get("limit") ? Number(u.get("limit")) : undefined,
  }));
});
