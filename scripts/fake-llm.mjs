// Tiny OpenAI-compatible fake used only to smoke-test /api/chat plumbing without an API key.
import http from "node:http";
http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    const body = JSON.parse(b || "{}");
    const last = body.messages[body.messages.length - 1];
    const sse = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
    res.writeHead(200, { "content-type": "text/event-stream" });
    const base = { id: "x", object: "chat.completion.chunk", created: 1, model: "fake" };
    if (last.role === "tool") {
      sse({ ...base, choices: [{ index: 0, delta: { role: "assistant", content: "Your profile is loaded. What would you like to eat?" }, finish_reason: null }] });
      sse({ ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
    } else {
      sse({ ...base, choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "get_profile", arguments: "{}" } }] }, finish_reason: null }] });
      sse({ ...base, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
    }
    res.write("data: [DONE]\n\n"); res.end();
  });
}).listen(4010, () => console.log("fake llm on 4010"));
