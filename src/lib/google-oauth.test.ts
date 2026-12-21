import assert from "node:assert/strict";
import test from "node:test";
import { finishGoogleOAuth, startGoogleOAuth } from "./google-oauth";

const origin = "https://evermind.pages.dev";
const callback = origin + "/auth/callback";
test("Google uses the dedicated same-origin callback", async () => {
  let calls = 0;
  await startGoogleOAuth(
    {
      async signInWithOAuth(input) {
        calls++;
        assert.deepEqual(input, { provider: "google", options: { redirectTo: callback } });
        return { data: { url: "https://example.org/authorize" }, error: null };
      },
    },
    origin,
  );
  assert.equal(calls, 1);
  await assert.rejects(
    startGoogleOAuth(
      {
        async signInWithOAuth() {
          return { data: { url: null }, error: new Error("provider unavailable") };
        },
      },
      origin,
    ),
  );
});
test("callback exchanges a single code and requires a session", async () => {
  const calls: string[] = [];
  const url = new URL(callback + "?code=one-time&next=https://example.org");
  assert.equal(
    await finishGoogleOAuth(
      {
        async exchangeCodeForSession(code) {
          calls.push(code);
          return { data: { session: {} }, error: null };
        },
      },
      url,
    ),
    "success",
  );
  assert.deepEqual(calls, ["one-time"]);
  for (const error of [null, new Error("expired")]) {
    assert.equal(
      await finishGoogleOAuth(
        {
          async exchangeCodeForSession() {
            return { data: { session: null }, error };
          },
        },
        url,
      ),
      "failed",
    );
  }
  assert.equal(
    await finishGoogleOAuth(
      {
        async exchangeCodeForSession() {
          throw Error("offline");
        },
      },
      url,
    ),
    "failed",
  );
});
test("missing, ambiguous and provider error callbacks never exchange", async () => {
  let calls = 0;
  const auth = {
    async exchangeCodeForSession() {
      calls++;
      return { data: { session: {} }, error: null };
    },
  };
  for (const query of [
    "",
    "?code=",
    "?code=x&code=y",
    "?error_description=private&code=x",
    "#error_code=expired",
  ]) {
    assert.equal(await finishGoogleOAuth(auth, new URL(callback + query)), "failed");
  }
  assert.equal(
    await finishGoogleOAuth(auth, new URL(callback + "?code=x#error=access_denied")),
    "cancelled",
  );
  assert.equal(calls, 0);
});

import { isProjectVerifier } from "./user-scope";

test("pending exchange preserves only the project's PKCE verifier keys", () => {
  const prefix = "sb-mkkrcfiyckjgxqfuexqu-auth-token";
  for (const suffix of ["-code-verifier", "-flow-abc123-code-verifier", "-flows-code-verifier"]) {
    assert.equal(isProjectVerifier(prefix + suffix), true);
  }
  for (const key of [prefix, prefix + "-user", "sb-other-auth-token-code-verifier"]) {
    assert.equal(isProjectVerifier(key), false);
  }
});
