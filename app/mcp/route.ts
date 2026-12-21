/**
 * Twiggy MCP server (Streamable HTTP, stateless) at /mcp. Bearer-token auth; every tool is built from lib/tools.ts.
 * Test with:  npx @modelcontextprotocol/inspector  -> Streamable HTTP, URL http://localhost:3000/mcp, header Authorization: Bearer <token>
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { authenticate, bearerFrom } from "@/lib/auth";
import { TOOLS, runTool } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function buildServer(userId: string) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });
  for (const t of TOOLS) {
    server.registerTool(
      t.name,
      {
        title: t.title,
        description: t.description,
        inputSchema: t.input,
        outputSchema: t.output,
        annotations: { readOnlyHint: t.readOnly, destructiveHint: false, openWorldHint: false },
      },
      async (args: Record<string, unknown>) => {
        const r = await runTool(t.name, userId, args);
        // errors carry no structuredContent: clients validate that against the success outputSchema
        if (!r.ok) return { isError: true, content: [{ type: "text" as const, text: JSON.stringify({ error: r.error }) }] };
        return { content: [{ type: "text" as const, text: JSON.stringify(r.data) }], structuredContent: r.data as Record<string, unknown> };
      },
    );
  }
  return server;
}

async function handle(req: Request): Promise<Response> {
  const user = await authenticate(bearerFrom(req));
  if (!user) {
    return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized: send 'Authorization: Bearer <token>'" }, id: null }), {
      status: 401, headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="twiggy"' },
    });
  }
  const server = buildServer(user.id);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // response body is fully built for JSON mode; release resources
    void z;
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
