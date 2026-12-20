import { runtimeValue } from "@/lib/worker-context.server";
// Independent mining credentials must never authorize a different schedule.
export async function authenticateCronRequest(
  request: Request,
  scope?: "mining",
): Promise<Response | null> {
  const miningSecret = runtimeValue("CRON_SECRET") || runtimeValue("MINING_CRON_SECRET");
  // Preserve old schedules during cutover only. A configured mining key supersedes them.
  const currentSecret = runtimeValue("PAYOUT_CRON_SECRET");
  const previousSecret = currentSecret && runtimeValue("PAYOUT_CRON_SECRET_PREVIOUS");
  const secrets =
    scope === "mining"
      ? miningSecret
        ? [miningSecret]
        : []
      : [currentSecret, previousSecret].filter((value): value is string => !!value);

  if (!secrets.length) {
    return new Response("Server configuration error", { status: 500 });
  }

  const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "");
  const token = match?.[1];
  if (!token) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  const providedDigest = digest(token);
  if (!secrets.some((secret) => timingSafeEqual(providedDigest, digest(secret)))) {
    return new Response("Unauthorized", { status: 401 });
  }

  return null;
}
