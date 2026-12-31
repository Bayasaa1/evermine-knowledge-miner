import { test } from "node:test";
import assert from "node:assert/strict";
import { desktopTopicIds, rankSearchResults } from "./search-relevance";

const item = (title: string, tags: string[] = [], subtitle = "") =>
  ({ id: title, kind: "videos" as const, title, subtitle, tags });

test("Rust as a title word outranks tags and Trust without changing the underlying results", () => {
  const rows = [item("Trust your AI"), item("Programming", ["Rust"]), item("Learning RUST!"),
    item("Rust"), item("A Rust developer"), item("Unrelated"), item("Code", [], "Rust Lab")];
  assert.deepEqual(rankSearchResults(rows, " rust ").map((r) => r.title),
    ["Rust", "Learning RUST!", "A Rust developer", "Code", "Programming", "Trust your AI"]);
  assert.equal(rows[0]?.title, "Trust your AI");
  assert.equal(rankSearchResults(rows, "  "), rows);
});

test("handles literal special characters and Unicode word boundaries", () => {
  for (const word of ["C++", "[AI]", "Оюун", "지식"]) {
    const title = item("1. " + word + "!");
    const rows = [item("x" + word), title, item("else")];
    assert.deepEqual(rankSearchResults(rows, word), [title, rows[0]]);
  }
});

test("desktop discovery limits unique topics and preserves the source order and labels for phones", () => {
  const rows = ["TDD", " tdd ", "AI   Team", "ai team", "Оюун", "оюун", "  ", "개발"].map(itemTitle => item(itemTitle));
  assert.deepEqual([...desktopTopicIds(rows, 2)], ["TDD", "AI   Team"]);
  assert.deepEqual([...desktopTopicIds(rows)], ["TDD", "AI   Team", "Оюун", "개발"]);
  assert.equal(rows[1]?.title, " tdd ");
  assert.equal(rows.length, 8);
});
