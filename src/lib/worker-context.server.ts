/**
 * Per-request access to the Worker's ExecutionContext, so a route can hand a
 * long background promise to ctx.waitUntil and still answer immediately.
 */
import { AsyncLocalStorage } from "node:async_hooks";

type Ctx = { waitUntil?: (p: Promise<unknown>) => void; env?: Record<string, unknown> };
export const workerContext = new AsyncLocalStorage<Ctx | undefined>();

// Nitro Pages augments the original Request. Read it before forwarding clones the request.
export function requestContext(request: Request, env?: unknown, ctx?: unknown): Ctx {
  const runtime = (
    request as Request & {
      runtime?: { cloudflare?: { env?: Ctx["env"]; context?: Ctx } };
    }
  ).runtime?.cloudflare;
  const context = runtime?.context ?? (ctx as Ctx | undefined);
  const bindings = runtime?.env ?? (env as Ctx["env"]);
  return {
    ...(bindings ? { env: bindings } : {}),
    ...(context?.waitUntil ? { waitUntil: context.waitUntil.bind(context) } : {}),
  };
}

export function runtimeValue(name: string): string | undefined {
  const binding = workerContext.getStore()?.env?.[name];
  return (typeof binding === "string" ? binding : process.env[name])?.trim() || undefined;
}

export function canKeepAlive(): boolean {
  return typeof workerContext.getStore()?.waitUntil === "function";
}

/** Keep `promise` alive after the response is sent (no-op outside Workers). */
export function keepAlive(promise: Promise<unknown>): void {
  const ctx = workerContext.getStore();
  try {
    ctx?.waitUntil?.(promise);
  } catch {
    /* the floating promise still runs in Node dev */
  }
}
