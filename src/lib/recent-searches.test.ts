import { it as test } from "node:test";
import assert from "node:assert/strict";
import { recentSearches, rememberSearch } from "./recent-searches";

test("recent searches keep exactly the six newest non-empty terms", () => {
  assert.deepEqual(rememberSearch(["one", "two", "three", "four", "five", "six"], "seven"),
    ["seven", "one", "two", "three", "four", "five"]);
  assert.deepEqual(rememberSearch(["one"], "  "), ["one"]);
});

test("recent search selections move to the front without duplicate terms", () => {
  assert.deepEqual(rememberSearch(["Python", "React"], " react "), ["react", "Python"]);
  assert.deepEqual(recentSearches([null, 42, "", " code ", "Code"]), ["code"]);
  assert.deepEqual(recentSearches({}), []);
});