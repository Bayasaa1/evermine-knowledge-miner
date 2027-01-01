import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { publicKey, createSupabaseFetch } from "@/integrations/supabase/transport";
import { apiFetch } from "./api-fetch";
import { CALLBACK_PATH } from "./google-oauth";
import { DRIVE_SCOPE } from "./connectors/drive";

const pending = "evermind-drive-consent";
export const resultKey = "evermind-drive-result";
const storageKey = "evermind-drive-pkce";
const isVerifier = (key: string) =>
  key.startsWith(storageKey + "-") && key.endsWith("-code-verifier");
function clearPending() {
  sessionStorage.removeItem(pending);
  for (const key of Object.keys(sessionStorage))
    if (isVerifier(key)) sessionStorage.removeItem(key);
}

// Only persist PKCE state for this redirect. Never overwrite the signed-in
// account or put Google's access/refresh tokens into browser storage.
function isolated() {
  const key = publicKey(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "");
  return createClient(import.meta.env.VITE_SUPABASE_URL ?? "", key, {
    global: { fetch: createSupabaseFetch(key) },
    auth: {
      storageKey,
      flowType: "pkce",
      detectSessionInUrl: false,
      autoRefreshToken: false,
      storage: {
        getItem: (k) => (isVerifier(k) ? sessionStorage.getItem(k) : null),
        setItem: (k, v) => {
          if (isVerifier(k)) sessionStorage.setItem(k, v);
        },
        removeItem: (k) => {
          if (isVerifier(k)) sessionStorage.removeItem(k);
        },
      },
    },
  }).auth;
}
export function driveOptions(origin: string, id: string, email?: string) {
  return {
    provider: "google" as const,
    options: {
      redirectTo: origin + CALLBACK_PATH + "?drive=" + encodeURIComponent(id),
      scopes: DRIVE_SCOPE,
      queryParams: {
        access_type: "online",
        include_granted_scopes: "false",
        ...(email ? { login_hint: email } : {}),
      },
    },
  };
}
export async function startDrive() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Sign in");
  const id = crypto.randomUUID();
  sessionStorage.setItem(pending, JSON.stringify({ id, owner: session.user.id, time: Date.now() }));
  try {
    const { data, error } = await isolated().signInWithOAuth(
      driveOptions(location.origin, id, session.user.email),
    );
    if (error || !data.url) throw new Error("Drive unavailable");
  } catch {
    clearPending();
    throw new Error("Drive unavailable");
  }
}
export async function finishDrive(url: URL) {
  let result = "failed";
  try {
    const state = JSON.parse(sessionStorage.getItem(pending) ?? "null");
    if (!state || state.id !== url.searchParams.get("drive") || Date.now() - state.time > 600000)
      return;
    const codes = url.searchParams.getAll("code");
    if (
      url.searchParams.has("error") ||
      url.hash.includes("error=") ||
      codes.length !== 1 ||
      !codes[0]
    ) {
      result = "cancelled";
      return;
    }
    const {
      data: { session: current },
    } = await supabase.auth.getSession();
    if (!current || current.user.id !== state.owner) return;
    const { data, error } = await isolated().exchangeCodeForSession(codes[0]);
    if (error || !data.session?.provider_token) return;
    if (data.session.user.id !== current.user.id) {
      result = "account";
      return;
    }
    const res = await apiFetch("/api/connectors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "googleDrive",
        owner: current.user.id,
        providerToken: data.session.provider_token,
      }),
    });
    result =
      res.ok && (await res.json()).ok === true
        ? "connected"
        : res.status === 403
          ? "admin"
          : res.status === 424
            ? "permission"
            : "failed";
  } catch {
    result = "failed";
  } finally {
    try {
      clearPending();
      sessionStorage.setItem(resultKey, result);
    } finally {
      location.replace("/settings?panel=connectors");
    }
  }
}
