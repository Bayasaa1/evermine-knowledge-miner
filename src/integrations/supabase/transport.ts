/** Opaque API keys belong in apikey. Only a user's session JWT can replace them as bearer. */
export function createSupabaseFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
    if (/^Bearer\s+sb_(publishable|secret)_/i.test(headers.get("authorization") ?? "")) {
      headers.delete("authorization");
    }
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

export function publicKey(value: string) {
  const key = value.trim();
  if (!key.startsWith("sb_publishable_")) throw new Error("Supabase requires a public browser key");
  return key;
}
