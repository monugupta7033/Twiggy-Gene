import { createEvalUser } from "@/lib/auth";
import { errorResponse, json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/** POST /api/eval/token  { diet?, allergens?, city?, budget?, name?, address?, lat?, lng? }  ->  { token, user } */
export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const profile = (body.profile && typeof body.profile === "object" ? body.profile : body) as Record<string, unknown>;
    const { token, user } = await createEvalUser(profile);
    return json({ token, access_token: token, token_type: "Bearer", user });
  } catch (e) {
    return errorResponse(e);
  }
}
