import { test } from "node:test";
import assert from "node:assert/strict";
import { selectProjectEpisode } from "./episode-navigation";

const episodes = ["earliest", "middle", "latest"].map((id) => ({ id, projectId: "project" }));
test("each episode position maps to exactly that video, earliest first and latest last", () => {
  assert.equal(selectProjectEpisode(episodes, "project", 0)?.id, "earliest");
  assert.equal(selectProjectEpisode(episodes, "project", 2)?.id, "latest");
  assert.deepEqual(episodes.map((_, index) => selectProjectEpisode(episodes, "project", index)?.id), ["earliest", "middle", "latest"]);
});
test("long series retain every selectable episode without a count cap", () => {
  const long = Array.from({ length: 200 }, (_, index) => ({ id: String(index), projectId: "project" }));
  assert.equal(selectProjectEpisode(long, "project", 199)?.id, "199");
});
test("missing, invalid and cross-project episode selections cannot switch playback", () => {
  for (const index of [-1, 3, 0.5, NaN]) assert.equal(selectProjectEpisode(episodes, "project", index), undefined);
  assert.equal(selectProjectEpisode(episodes, "other", 0), undefined);
  assert.equal(selectProjectEpisode(episodes, undefined, 0), undefined);
});