// JWT verification at the gateway is followed by a current Auth user lookup
// and the same database predicate used by the Council RLS policies.
type Env = (name: string) => string | undefined;
const fallback = "claude-sonnet-4-6";
const modelId = (value: unknown) =>
  typeof value === "string" && /^claude-[a-z0-9.-]{2,75}$/.test(value) ? value : null;

export async function handleCouncilClaude(req: Request, env: Env, send: typeof fetch = fetch) {
  const reply = (status: number, body: object) =>
    Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  const denied = () => reply(403, { error: "Forbidden" });
  const auth = req.headers.get("Authorization");
  if (req.method !== "POST" || !auth?.startsWith("Bearer ")) return denied();
  const url = env("SUPABASE_URL");
  const apikey = env("SUPABASE_ANON_KEY");
  if (url !== "https://mkkrcfiyckjgxqfuexqu.supabase.co" || !apikey) return denied();
  const headers = { Authorization: auth, apikey, "Content-Type": "application/json" };
  try {
    const options = { headers, redirect: "error" as const, signal: AbortSignal.timeout(5000) };
    const userRes = await send(url + "/auth/v1/user", options);
    if (!userRes.ok) return denied();
    const user = await userRes.json();
    if (!user?.id || user.email !== "bayasaa61@gmail.com" || !user.email_confirmed_at)
      return denied();
    const verified = await send(url + "/rest/v1/rpc/is_council_founder", {
      ...options,
      method: "POST",
      body: "{}",
    });
    if (!verified.ok || (await verified.json()) !== true) return denied();
  } catch {
    return denied();
  }
  const key = env("ANTHROPIC_API_KEY")?.trim();
  const model = modelId(env("CLAUDE_COUNCIL_MODEL")) ?? modelId(env("ANTHROPIC_MODEL")) ?? fallback;
  const input = await req.json().catch(() => null);
  if (input?.action === "status") return reply(200, { ready: Boolean(key), model });
  if (!key) return reply(503, { error: "CLAUDE_KEY_NEEDED" });
  if (
    input?.action !== "generate" ||
    typeof input.system !== "string" ||
    input.system.length > 32000 ||
    !Array.isArray(input.messages) ||
    !input.messages.length ||
    input.messages.length > 14 ||
    JSON.stringify(input.messages).length > 64000
  )
    return reply(400, { error: "INVALID_TURN" });

  const messages: { role: string; content: string }[] = [];
  for (const turn of input.messages) {
    if (!["assistant", "user"].includes(turn?.role) || typeof turn.content !== "string") {
      return reply(400, { error: "INVALID_MESSAGE" });
    }
    if (!messages.length && turn.role === "assistant") continue;
    const last = messages.at(-1);
    if (last?.role === turn.role && last) last.content += "\n\n" + turn.content;
    else messages.push({ role: turn.role, content: turn.content });
  }
  if (messages.at(-1)?.role !== "user") return reply(400, { error: "INVALID_TURN" });
  const requested = modelId(input.model);
  const selected =
    requested === model || requested === "claude-opus-4-6" || requested === fallback
      ? requested
      : model;
  const signal = AbortSignal.timeout(36000);
  try {
    for (const candidate of new Set([selected, fallback])) {
      const response = await send("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal,
        redirect: "error",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: candidate,
          system: input.system,
          messages,
          max_tokens: Number.isInteger(input.maxTokens)
            ? Math.min(700, Math.max(1, input.maxTokens))
            : 700,
        }),
      });
      if (response.status === 404) continue;
      if (!response.ok) return reply(502, { error: "CLAUDE_UNAVAILABLE" });
      const data = await response.json();
      const text = data.content
        .filter((b: { type: string }) => b.type === "text")
        .map((b: { text: string }) => b.text)
        .join("")
        .trim();
      if (!text || text.includes(key)) break;
      return reply(200, {
        text,
        model: candidate,
        inputTokens: Number(data.usage?.input_tokens) || 0,
        outputTokens: Number(data.usage?.output_tokens) || 0,
      });
    }
  } catch {
    /* Never return provider response bodies or credentials. */
  }
  return reply(502, { error: "CLAUDE_UNAVAILABLE" });
}
