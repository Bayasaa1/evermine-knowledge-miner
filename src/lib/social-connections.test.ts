import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { filterSocialConnections, followerCountAfter, withConnectionFollow, type SocialConnection } from "./social-connections";

const people: SocialConnection[] = [
  { id: "a", name: "Baterdene", username: "bayasaa", avatarUrl: null, isFollowing: false },
  { id: "b", name: "Sarah Kim", username: "sarah_k", avatarUrl: null, isFollowing: true },
];

describe("social connection presentation and optimistic state", () => {
  it("filters names and handles without requiring the @ prefix", () => {
    assert.deepEqual(filterSocialConnections(people, "@BAYASAA").map((person) => person.id), ["a"]);
    assert.deepEqual(filterSocialConnections(people, "sarah").map((person) => person.id), ["b"]);
    assert.equal(filterSocialConnections(people, " ").length, 2);
  });

  it("changes only the selected person's Follow state", () => {
    const next = withConnectionFollow(people, "a", true);
    assert.equal(next[0]?.isFollowing, true);
    assert.equal(next[1]?.isFollowing, true);
    assert.equal(people[0]?.isFollowing, false);
  });

  it("updates follower counts exactly once and never below zero", () => {
    assert.equal(followerCountAfter(4, false, true), 5);
    assert.equal(followerCountAfter(4, true, false), 3);
    assert.equal(followerCountAfter(4, true, true), 4);
    assert.equal(followerCountAfter(0, true, false), 0);
  });
});
