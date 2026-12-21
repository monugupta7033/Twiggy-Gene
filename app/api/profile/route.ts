import { getProfile, updateProfile } from "@/lib/auth";
import { json, readJson, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
export const GET = withUser(async (_req, user) => json(await getProfile(user.id)));
export const PUT = withUser(async (req, user) => json(await updateProfile(user.id, await readJson(req))));
export const PATCH = PUT;
