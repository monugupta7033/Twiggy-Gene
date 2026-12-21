/** Business-rule error that is safe to show to the LLM / client. */
export class ToolError extends Error {
  constructor(
    public code: string,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ToolError";
  }
}
