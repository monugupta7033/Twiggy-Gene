import { createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from "ai";
import { authenticate, bearerFrom } from "@/lib/auth";
import { agentCall, getModel, llmConfigured } from "@/lib/agent";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const user = await authenticate(bearerFrom(req));
  if (!user) return json({ error: { code: "UNAUTHORIZED", message: "Sign in first" } }, 401);
  if (!llmConfigured()) return json({ error: { code: "LLM_NOT_CONFIGURED", message: "No LLM API key is configured on the server (see .env.example)." } }, 503);
  const body = (await req.json().catch(() => null)) as { messages?: UIMessage[] } | null;
  const messages = body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 80) return json({ error: { code: "INVALID_INPUT", message: "messages[] required (max 80)" } }, 400);
  if (messages.some((m) => m.role === "user" && JSON.stringify(m).length > 4000)) return json({ error: { code: "INVALID_INPUT", message: "Message too long" } }, 400);
  const cfg = await agentCall(user.id, messages);
  const result = streamText({ model: getModel(), ...cfg });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream, onError: () => "Genie hit an error. Please try again." }) });
}
