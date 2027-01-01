import { test } from "node:test";
import assert from "node:assert/strict";
import { singleVideoLink, privateDestination, draftName } from "./quick-create";

test("Create accepts one video without enrolling a whole playlist", () => {
  assert.equal(
    singleVideoLink("https://youtu.be/abcdefghijk?list=PL123"),
    "https://www.youtube.com/watch?v=abcdefghijk",
  );
  assert.equal(singleVideoLink("https://youtube.com/playlist?list=PL123"), null);
  assert.equal(singleVideoLink("https://example.org/watch?v=abcdefghijk"), null);
});
test("auto filing never selects a public or unrelated project", () => {
  const personas = [{ id: "a", name: "A" }];
  const draft = { id: "1", title: draftName, persona_id: "a", published: false };
  assert.equal(privateDestination(personas, [draft], "", "")?.project, draft);
  assert.equal(privateDestination(personas, [{ ...draft, published: true }], "a", "1"), null);
  assert.equal(privateDestination(personas, [{ ...draft, persona_id: "b" }], "a", "1"), null);
  assert.equal(
    privateDestination(personas, [{ ...draft, title: "Other" }], "", "")?.project,
    undefined,
  );
  assert.equal(
    privateDestination([...personas, { id: "b", name: "B" }], [draft], "", "")?.persona,
    undefined,
  );
});
