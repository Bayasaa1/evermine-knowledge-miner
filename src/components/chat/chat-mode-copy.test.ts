import { test } from "node:test";
import assert from "node:assert/strict";
import { COPY } from "./chat-mode-copy";

test("chat modes have complete Mongolian and Korean labels", () => {
  for (const lang of ["mn", "ko"] as const) {
    assert.deepEqual(Object.keys(COPY[lang]), Object.keys(COPY.en));
    for (const label of Object.values(COPY[lang])) assert.ok(label.trim());
  }
});
