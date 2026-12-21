export const CALLBACK_PATH = "/auth/callback";

type OAuthClient = {
  signInWithOAuth(input: { provider: "google"; options: { redirectTo: string } }): Promise<{
    data: { url: string | null };
    error: unknown;
  }>;
  exchangeCodeForSession(code: string): Promise<{
    data: { session: unknown };
    error: unknown;
  }>;
};

export async function startGoogleOAuth(auth: Pick<OAuthClient, "signInWithOAuth">, origin: string) {
  const { data, error } = await auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: origin + CALLBACK_PATH },
  });
  if (error || !data.url) throw new Error("Google sign-in unavailable");
}

export async function finishGoogleOAuth(
  auth: Pick<OAuthClient, "exchangeCodeForSession">,
  url: URL,
): Promise<"success" | "cancelled" | "failed"> {
  for (const params of [url.searchParams, new URLSearchParams(url.hash.slice(1))]) {
    if (params.get("error") === "access_denied") return "cancelled";
    if (["error", "error_code", "error_description"].some((key) => params.has(key)))
      return "failed";
  }
  const codes = url.searchParams.getAll("code");
  const code = codes[0]?.trim();
  if (codes.length !== 1 || !code) return "failed";
  try {
    const { data, error } = await auth.exchangeCodeForSession(code);
    return !error && data.session ? "success" : "failed";
  } catch {
    return "failed";
  }
}
