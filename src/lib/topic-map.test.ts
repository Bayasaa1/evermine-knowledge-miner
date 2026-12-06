import { test } from "node:test";
import assert from "node:assert/strict";
import { bridgeQuery } from "./topic-map.server";

test("ангараг bridges to space and Mars topic words", () => {
  const words = bridgeQuery("Ангараг дээр очих");
  for (const word of ["ангараг", "space", "starship", "mars", "colonization"]) assert.ok(words.includes(word), word);
});
test("ирээдүй and ireedui both bridge to future topic words", () => {
  for (const query of ["ирээдүй", "ireedui"]) {
    const words = bridgeQuery(query);
    for (const word of ["humanity", "civilization", "future"]) assert.ok(words.includes(word), `${query}: ${word}`);
  }
});