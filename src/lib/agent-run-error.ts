export class AgentRunError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 403 | 404 | 409,
  ) {
    super(message);
  }
}

export function agentRunErrorResponse(err: unknown, fallback: (err: unknown) => Response) {
  return err instanceof AgentRunError
    ? Response.json({ error: err.message }, { status: err.statusCode })
    : fallback(err);
}
