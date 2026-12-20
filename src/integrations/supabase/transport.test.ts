import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { requestContext, workerContext } from "@/lib/worker-context.server";
import { requestClient } from "./request.server";
import { createSupabaseFetch, publicKey } from "./transport";
import { supabaseErrorMessage } from "./display-error";

test("Supabase REST, Auth and admin requests keep opaque keys out of Authorization", async () => {
  const original = globalThis.fetch;
  const requests: Headers[] = [];
  globalThis.fetch = async (_input, init) => {
    requests.push(new Headers(init?.headers));
    return Response.json([]);
  };
  try {
    const url = "https://mkkrcfiyckjgxqfuexqu.supabase.co";
    const key = "sb_publishable_fixture";
    const service = "sb_secret_fixture";
    const jwt = "user.access.token";
    const request = Object.assign(new Request(url), {
      runtime: { cloudflare: { env: { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } } },
    });
    await workerContext.run(requestContext(request), async () => {
      await requestClient().from("projects").select("id");
      await requestClient(jwt).from("projects").select("id");
      await requestClient().auth.getUser(jwt);
      assert.throws(() => requestClient(key), /user access token/);
    });
    const admin = createClient(url, service, {
      global: { fetch: createSupabaseFetch(service) },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.from("projects").select("id");
    assert.deepEqual(
      requests.map((h) => [h.get("apikey"), h.get("authorization")]),
      [
        [key, null],
        [key, "Bearer " + jwt],
        [key, "Bearer " + jwt],
        [service, null],
      ],
    );
    assert.throws(() => publicKey(service), /public browser key/);
  } finally {
    globalThis.fetch = original;
  }
});

test("show returned HTTP status and Supabase code without fabricating a callback status", () => {
  assert.equal(
    supabaseErrorMessage({ status: 403, code: "42501", message: "permission denied" }),
    "HTTP 403 · 42501 · permission denied",
  );
  assert.equal(
    supabaseErrorMessage({
      name: "AuthImplicitGrantRedirectError",
      status: 500,
      details: { code: "otp_expired" },
      message: "Link expired",
    }),
    "otp_expired · Link expired",
  );
  assert.equal(supabaseErrorMessage({ status: 0, message: "Failed to fetch" }), "Failed to fetch");
  assert.doesNotMatch(
    supabaseErrorMessage({
      message: "access_token=private sb_secret_fixture eyJabc.abc.xyz",
      details: "internal",
    }),
    /private|fixture|eyJabc|internal/,
  );
});
