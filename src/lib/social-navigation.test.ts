import assert from "node:assert/strict";
import test from "node:test";
import { accountTabSearch, hasInAppBack, socialParent, socialTabSearch } from "./social-navigation";
import type { SocialPage } from "./social-page";

const account: SocialPage["account"] = { id: "owner", username: "creator", name: "Creator", avatarUrl: null, bio: "", isOwner: false, isFollowing: false, isMutual: false, projects: 0, followers: 0, following: 0 };
const project: SocialPage["project"] = { id: "project", title: "Project", description: "", coverUrl: null, creatorName: "Creator", creatorAvatarUrl: null, price: 0, currency: "USD", published: true, personaId: "persona", ownerId: "owner", updatedAt: "2026-12-07" };

test("direct project links fall back to the parent persona", () => {
  assert.deepEqual(socialParent({ kind: "project", account, project }), { to: "/persona/$id", params: { id: "persona" } });
});
test("unfiled projects fall back to their account", () => {
  assert.deepEqual(socialParent({ kind: "project", account, project: { ...project, personaId: null } }), { to: "/u/$handle", params: { handle: "creator" } });
});
test("personas fall back to their account", () => {
  assert.deepEqual(socialParent({ kind: "persona", account, project: null }), { to: "/u/$handle", params: { handle: "creator" } });
});
test("accounts and missing parents fall back to Home", () => {
  assert.deepEqual(socialParent({ kind: "account", account, project: null }), { to: "/" });
  assert.deepEqual(socialParent({ kind: "persona", account: { ...account, username: "" }, project: null }), { to: "/" });
});
test("external browser entries never count as an in-app Back target", () => {
  assert.equal(hasInAppBack(3, 0), false);
  assert.equal(hasInAppBack(3, undefined), false);
  assert.equal(hasInAppBack(1, 0), false);
  assert.equal(hasInAppBack(2, 1), true);
});
test("social tabs survive URL navigation and reject invalid tabs", () => {
  assert.deepEqual(socialTabSearch({ __TSearchSchemaInput__: "TSearchSchemaInput", tab: "videos" }), { tab: "videos" });
  assert.deepEqual(socialTabSearch({ __TSearchSchemaInput__: "TSearchSchemaInput", tab: "saved" }), { tab: "saved" });
  assert.deepEqual(socialTabSearch({ __TSearchSchemaInput__: "TSearchSchemaInput", tab: "invalid" }), { tab: "projects" });
});
test("account profile defaults to Personas", () => {
  assert.deepEqual(accountTabSearch({ __TSearchSchemaInput__: "TSearchSchemaInput" }), { tab: "personas" });
});
