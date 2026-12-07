import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { socialPageDescription, socialPageImage, socialPageTitle, type SocialPage } from "./social-page";

function page(kind: SocialPage["kind"]): SocialPage {
  return {
    kind,
    account: { id: "u1", username: "bayasaa", name: "Baterdene", avatarUrl: null, bio: "", isOwner: false, isFollowing: false, isMutual: false, projects: 1, followers: 2, following: 3 },
    persona: kind === "persona" ? { id: "p1", name: "Elonmusk1", handle: "@elonmusk1", bio: "Technology and engineering", avatarUrl: null, tags: [], ownerId: "u1" } : null,
    project: kind === "project" ? { id: "pr1", title: "Software Architecture", description: "TDD and delivery", coverUrl: null, creatorName: "Dave Farley", creatorAvatarUrl: null, price: 0, currency: "USD", published: true, personaId: "p1", ownerId: "u1", updatedAt: "2026-01-01" } : null,
    personas: [], projects: [],
    videos: [{ id: "v1", projectId: "pr1", title: "Clip", description: "", youtubeId: "abc123def45", thumbnailUrl: null, tags: [], viewCount: 0, sequenceIndex: 0, createdAt: "2026-01-01" }],
  };
}

describe("social page presentation", () => {
  it("uses each dedicated page's own title and description", () => {
    assert.equal(socialPageTitle(page("account")), "Baterdene (@bayasaa) — Evermind");
    assert.equal(socialPageTitle(page("persona")), "Elonmusk1 — Evermind");
    assert.equal(socialPageTitle(page("project")), "Software Architecture — Evermind");
    assert.equal(socialPageDescription(page("project")), "TDD and delivery");
  });
  it("uses a real published video thumbnail when custom social images are absent", () => {
    assert.equal(socialPageImage(page("persona")), "https://i.ytimg.com/vi/abc123def45/hqdefault.jpg");
  });
  it("does not create an absolute social image for an empty page", () => {
    assert.equal(socialPageImage(undefined), null);
  });
});
