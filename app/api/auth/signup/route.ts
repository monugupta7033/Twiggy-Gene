import { signup } from "@/lib/auth";
import { errorResponse, json, readJson } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const b = await readJson(req);
    const { email, password, ...profile } = b;
    return json(await signup(String(email ?? ""), String(password ?? ""), profile), 201);
  } catch (e) { return errorResponse(e); }
}
