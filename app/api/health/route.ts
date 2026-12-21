import { getDb } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  const db = await getDb();
  const [r] = await db.query("SELECT (SELECT count(*)::int FROM restaurants) AS restaurants, (SELECT count(*)::int FROM dishes) AS dishes");
  return Response.json({ ok: true, db: db.kind, ...r });
}
