import { login } from "@/lib/auth";
import { errorResponse, json, readJson } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const b = await readJson(req);
    return json(await login(String(b.email ?? ""), String(b.password ?? "")));
  } catch (e) { return errorResponse(e); }
}
