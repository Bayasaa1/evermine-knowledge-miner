import { setTimeout as sleep } from "node:timers/promises";
import { projectUrl } from "../src/supabase-project.ts";
import { check, ImportError, type Media } from "./backup-stream.ts";

type Info = {
  size?: number;
  metadata?: { size?: number };
  statusCode?: string;
  error?: string;
  id?: string;
  email?: string;
  public?: boolean;
};
export function destination(key: string, send: typeof fetch = fetch) {
  check(
    /^sb_secret_[\w-]+$/.test(key),
    "Set SUPABASE_SERVICE_ROLE_KEY to the destination sb_secret_ key",
  );
  const ready = new Set<string>();
  async function api(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("apikey", key);
    return send(projectUrl + path, {
      signal: AbortSignal.timeout(60000),
      ...init,
      headers,
      redirect: "error",
    });
  }
  async function lookup(path: string) {
    const r = await api(path);
    const data = (await r.json()) as Info;
    if (r.ok) return data;
    if (
      r.status === 404 ||
      (r.status === 400 && (Number(data.statusCode) === 404 || data.error === "not_found"))
    )
      return null;
    throw new ImportError(`Target lookup HTTP ${r.status}`);
  }
  async function ensureBucket(bucket: string) {
    if (ready.has(bucket)) return;
    const info = await lookup("/storage/v1/bucket/" + bucket);
    if (!info) {
      const r = await api("/storage/v1/bucket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: bucket, name: bucket, public: false }),
      });
      await r.body?.cancel();
      check(r.ok, `Create ${bucket} HTTP ${r.status}`);
    } else check(info.public === false, `Refusing to expose backup in public bucket ${bucket}`);
    ready.add(bucket);
  }
  async function copy(f: Media, expiry: number) {
    await ensureBucket(f.bucket);
    const path = f.bucket + "/" + f.path.split("/").map(encodeURIComponent).join("/");
    const exists = async () => {
      const info = await lookup("/storage/v1/object/info/" + path);
      if (!info) return false;
      const size = info.size ?? info.metadata?.size;
      check(
        f.size === null || Number(size) === f.size,
        "Destination object size differs. No overwrite performed",
      );
      return true;
    };
    if (await exists()) return "skipped";
    check(Date.now() < expiry, "Download links expired. Export again to refresh the signed URLs");
    const signal = AbortSignal.timeout(60 * 60 * 1000);
    // Never reuse destination headers on the source request, or follow redirects.
    const r = await send(f.download_url, {
      signal,
      redirect: "error",
      headers: { "Accept-Encoding": "identity" },
    });
    if (!r.ok || !r.body) {
      await r.body?.cancel();
      throw new ImportError(`Signed download HTTP ${r.status}. Check expiry and source storage`);
    }
    const length = r.headers.get("content-length");
    check(
      !length || f.size === null || Number(length) === f.size,
      "Source size differs from export",
    );
    const headers: Record<string, string> = {
      "Content-Type": f.content_type || r.headers.get("content-type") || "application/octet-stream",
      "x-upsert": "false",
    };
    if (f.size !== null || length) headers["Content-Length"] = String(f.size ?? length);
    const upload = await api("/storage/v1/object/" + path, {
      method: "POST",
      signal,
      headers,
      body: r.body,
      duplex: "half",
    } as RequestInit);
    await upload.body?.cancel();
    check(upload.ok, `Upload HTTP ${upload.status}. Check bucket size and quota`);
    check(await exists(), "Upload not visible");
    return "uploaded";
  }
  return {
    async createOwner(id: string, email: string) {
      const r = await api("/auth/v1/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, email, email_confirm: false }),
      });
      check(
        r.ok,
        `Auth user creation HTTP ${r.status}. Check email conflicts, project and Auth configuration`,
      );
      const data = (await r.json()) as Info;
      check(data.id === id, "Auth did not preserve the owner UUID");
    },
    async transfer(f: Media, expiry: number) {
      for (let n = 0; ; n++) {
        try {
          return await copy(f, expiry);
        } catch (e) {
          if (
            n === 2 ||
            (e instanceof ImportError &&
              /expired|size differs|public bucket|HTTP 40[013]/.test(e.message))
          )
            throw e;
          await sleep(500 * 2 ** n);
        }
      }
    },
  };
}
