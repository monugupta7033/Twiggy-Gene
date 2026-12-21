import { authenticate, bearerFrom, type UserProfile } from "./auth";
import { ToolError } from "./errors";
import { ZodError } from "zod";

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const STATUS: Record<string, number> = {
  INVALID_INPUT: 400, INVALID_CITY: 400, INVALID_DIET: 400, INVALID_EMAIL: 400, WEAK_PASSWORD: 400, INVALID_QUANTITY: 400,
  BAD_CREDENTIALS: 401, EMAIL_TAKEN: 409, UNKNOWN_TOOL: 404, RESTAURANT_NOT_FOUND: 404, DISH_NOT_FOUND: 404, ORDER_NOT_FOUND: 404,
  UNKNOWN_CITY: 400, INTERNAL: 500,
};
export const statusFor = (code: string) => STATUS[code] ?? 422;

export function errorResponse(e: unknown) {
  if (e instanceof ToolError) return json({ error: { code: e.code, message: e.message, details: e.details } }, statusFor(e.code));
  if (e instanceof ZodError) return json({ error: { code: "INVALID_INPUT", message: e.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") } }, 400);
  console.error(e);
  return json({ error: { code: "INTERNAL", message: "Internal error" } }, 500);
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (!text.trim()) return {};
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    throw new ToolError("INVALID_INPUT", "Request body must be valid JSON");
  }
}

export function withUser(handler: (req: Request, user: UserProfile, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    try {
      const user = await authenticate(bearerFrom(req));
      if (!user) return json({ error: { code: "UNAUTHORIZED", message: "Missing or invalid bearer token" } }, 401);
      return await handler(req, user, ctx);
    } catch (e) {
      return errorResponse(e);
    }
  };
}
