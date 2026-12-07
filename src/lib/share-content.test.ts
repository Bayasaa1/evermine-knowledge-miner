import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { participantId, shareUrl, evermindShareUrl, shareTargets, uniqueShareRooms, matchesSharedVideo } from "./share-content";

describe("content sharing rules", () => {
  it("videos are cards, never new AI participants", () => {
    assert.equal(participantId({ kind: "video", id: "clip", title: "Clip", url: "https://youtube.com", mindId: "persona:cts" }), null);
  });
  it("projects and personas keep their actual Mind identity", () => {
    assert.equal(participantId({ kind: "project", id: "abc", title: "Project", url: "/" }), "project:abc");
    assert.equal(participantId({ kind: "mind", id: "abc", title: "CTS", url: "/", mindId: "persona:cts" }), "persona:cts");
  });
  it("shared card links reject executable protocols", () => {
    assert.equal(shareUrl("javascript:alert(1)"), "");
    assert.equal(shareUrl("https://ever-mind.dev/search?q=CTS"), "https://ever-mind.dev/search?q=CTS");
  });
  it("video sharing always opens the exact Evermind video instead of YouTube", () => {
    const url = new URL(evermindShareUrl({ kind: "video", id: "clip-42", title: "Clip", url: "https://youtu.be/external", projectId: "project-7" }, "https://ever-mind.dev"));
    assert.equal(url.origin, "https://ever-mind.dev");
    assert.equal(url.pathname, "/");
    assert.equal(url.searchParams.get("video"), "clip-42");
    assert.equal(url.searchParams.get("project"), "project-7");
  });
  it("project targets open their dedicated Project Hub on the current origin", () => {
    const url = new URL(evermindShareUrl({ kind: "project", id: "project:p7", title: "Project", url: "https://youtube.com" }, "https://www.ever-mind.dev"));
    assert.equal(url.origin, "https://www.ever-mind.dev");
    assert.equal(url.pathname, "/project/p7");
    assert.equal(url.search, "");
  });
  it("persona targets open their dedicated Persona Profile", () => {
    const url = new URL(evermindShareUrl({ kind: "mind", id: "persona:c7", title: "Creator", url: "/search" }, "https://ever-mind.dev"));
    assert.equal(url.pathname, "/persona/c7");
  });
  it("account targets use their real handle and never become AI participants", () => {
    const content = { kind: "mind" as const, id: "user-7", title: "Creator", handle: "@creator", url: "/" };
    const url = new URL(evermindShareUrl(content, "https://ever-mind.dev"));
    assert.equal(url.pathname, "/u/creator");
    assert.equal(participantId(content), null);
  });
  it("only available video, project and creator targets are offered", () => {
    const content = { kind: "video" as const, id: "v7", title: "Video", url: "/", projectId: "p7", mindId: "persona:c7", creator: "Creator" };
    assert.deepEqual(shareTargets(content).map((t) => t.kind), ["video", "project", "mind"]);
    assert.deepEqual(shareTargets({ ...content, projectId: null, mindId: null }).map((t) => t.kind), ["video"]);
    assert.equal(shareTargets(content)[1]?.mindId, "project:p7");
    assert.equal(shareTargets(content)[2]?.mindId, "persona:c7");
  });
  it("deduplicates room IDs without merging distinct same-name rooms", () => {
    const rooms = [{ id: "a", title: "Moderator verification" }, { id: "a", title: "Moderator verification" }, { id: "b", title: "Moderator verification" }];
    assert.deepEqual(uniqueShareRooms(rooms).map((room) => room.id), ["a", "b"]);
  });
  it("opens saved video aliases without pinning unrelated videos when no link is selected", () => {
    const item = { id: "project:clip-42", contentId: "clip-42", youtubeId: "youtube-42" };
    assert.equal(matchesSharedVideo(item, "clip-42"), true);
    assert.equal(matchesSharedVideo(item, "project:clip-42"), true);
    assert.equal(matchesSharedVideo(item, "youtube-42"), true);
    assert.equal(matchesSharedVideo(item, "other-video"), false);
    assert.equal(matchesSharedVideo({ id: "native-42" }, undefined), false);
  });
});