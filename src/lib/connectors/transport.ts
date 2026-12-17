import type { ConnectorErrorCode } from "../agent-types";
export type Sleep = (ms: number) => Promise<void>;
export function redactConnectorError(message: string, secret?: string | null) {
  return secret ? message.replaceAll(secret, "[REDACTED]") : message;
}
export function normalizeConnectorError(err: unknown, secret?: string | null) {
  const message =
    typeof err === "number"
      ? "Connector HTTP " + err
      : err instanceof Error
        ? err.message
        : String(err);
  const status = Number(message.match(/HTTP (\d{3})$/)?.[1]);
  let errorCode: ConnectorErrorCode = "UNKNOWN";
  if (/SSRF|blocked unsafe|safety validation/i.test(message)) errorCode = "SSRF_BLOCKED";
  else if (/^MCP error/i.test(message)) errorCode = "MCP_ERROR";
  else if (
    status === 408 ||
    (err instanceof Error && /^(Abort|Timeout)Error$/.test(err.name)) ||
    /timeout|etimedout|timed out|aborted/i.test(message)
  )
    errorCode = "TIMEOUT";
  else if (status === 401 || status === 403) errorCode = "AUTH_FAILED";
  else if (status === 429) errorCode = "RATE_LIMITED";
  else if (status >= 400) errorCode = "HTTP_ERROR";
  else if (/blocked|outside connector/i.test(message)) errorCode = "SSRF_BLOCKED";
  else if (/invalid url|validation/i.test(message)) errorCode = "INVALID_URL";
  else if (err instanceof SyntaxError || /response|redirect/i.test(message))
    errorCode = "INVALID_RESPONSE";
  else if (
    /network|fetch failed|connection reset|broken pipe|epipe|failed to fetch|econn|enotfound|socket|unreachable|dns|unable to connect|connection refused|eai_again/i.test(
      message,
    )
  )
    errorCode = "UNREACHABLE";
  return {
    errorCode,
    error: redactConnectorError(
      err instanceof SyntaxError ? "Invalid connector response" : message,
      secret,
    ),
  };
}
export async function withReadOnlyRetry<T extends { status: number }>(
  request: () => Promise<T>,
  sleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await request();
      if (
        attempt >= 2 ||
        !(res.status === 408 || res.status === 429 || (res.status >= 500 && res.status < 600))
      )
        return res;
    } catch (err) {
      if (
        attempt >= 2 ||
        !["TIMEOUT", "UNREACHABLE"].includes(normalizeConnectorError(err).errorCode)
      )
        throw err;
    }
    await sleep(150 * 2 ** attempt);
  }
}
