import { it } from "node:test";
import assert from "node:assert/strict";
import { fetchVideoDetails } from "./youtube-meta.server";

it("ignores YouTube homepage boilerplate but preserves a video's actual description", async () => {
  const originalFetch = globalThis.fetch;
  let description = "Enjoy the videos and music you love, upload original content";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("youtubei") || url.includes("oembed")) return Response.json({});
    return new Response(`<meta name="description" content="${description}">`);
  }) as typeof fetch;
  try {
    assert.equal((await fetchVideoDetails("abcdefghijk")).description, "");
    description = "A practical C code review with pointer examples.";
    assert.equal((await fetchVideoDetails("abcdefghijk")).description, description);
  } finally {
    globalThis.fetch = originalFetch;
  }
});