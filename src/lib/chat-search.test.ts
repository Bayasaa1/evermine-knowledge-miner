import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { filterChatDirectory, mergeChatDirectory, parseChatSearch, type ChatDirectoryItem } from "@/lib/chat-search";

const row = (kind: ChatDirectoryItem["kind"], id: string, title: string, subtitle = "", updatedAt = "2026-12-01"): ChatDirectoryItem => ({ kind, id, title, subtitle, image: null, updatedAt });
const fixture = [
  row("persona", "persona:z", "Zara", "@zara"),
  row("persona", "persona:a", "Alpha Mind", "@alphamind"),
  row("account", "user:1", "Amar", "@amar"),
  row("account", "user:2", "Bat", "@alpha"),
  row("project", "project:1", "Atomic Notes", "Zara"),
  row("project", "project:2", "Physics", "Alpha Mind"),
  row("chat", "r1", "Alpha study group", "notes"),
];

describe("chat directory search", () => {
  test("parses account/persona and project prefixes", () => {
    assert.deepEqual(parseChatSearch("  @Al "), { mode: "people", term: "al" });
    assert.deepEqual(parseChatSearch("#Physics"), { mode: "projects", term: "physics" });
    assert.deepEqual(parseChatSearch("Physics"), { mode: "all", term: "physics" });
  });

  test("plain text includes every category and ranks title prefixes first", () => {
    const result = filterChatDirectory(fixture, "alpha");
    assert.deepEqual(result.map((item) => item.id), ["persona:a", "r1", "user:2", "project:2"]);
    assert.deepEqual(new Set(result.map((item) => item.kind)), new Set(["persona", "chat", "account", "project"]));
  });

  test("@ searches only personas and accounts, including one-character handles", () => {
    const result = filterChatDirectory(fixture, "@a");
    assert.deepEqual(result.map((item) => item.id), ["persona:a", "user:1", "user:2", "persona:z"]);
    assert.ok(result.every((item) => item.kind === "persona" || item.kind === "account"));
  });

  test("# alone lists recent projects without accounts or chats", () => {
    const recent = [row("project", "old", "Old", "", "2026-01-01"), row("project", "new", "New", "", "2026-12-07"), ...fixture];
    const result = filterChatDirectory(recent, "#");
    assert.deepEqual(result.map((item) => item.id).slice(0, 3), ["new", "project:1", "project:2"]);
    assert.ok(result.every((item) => item.kind === "project"));
  });

  test("#a puts project title prefixes before creator substring matches", () => {
    const result = filterChatDirectory(fixture, "#a");
    assert.deepEqual(result.map((item) => item.id), ["project:1", "project:2"]);
  });

  test("plain text includes matching existing chats but prefixes exclude chats", () => {
    assert.deepEqual(filterChatDirectory(fixture, "study").map((item) => item.id), ["r1"]);
    assert.deepEqual(filterChatDirectory(fixture, "@study"), []);
    assert.deepEqual(filterChatDirectory(fixture, "#study"), []);
  });

  test("remote rows replace stale base rows without duplicates", () => {
    const fresh = row("project", "project:1", "Atomic Notes", "New creator", "2026-12-07");
    const result = mergeChatDirectory([fresh], fixture);
    assert.equal(result.filter((item) => item.kind === "project" && item.id === "project:1").length, 1);
    assert.equal(result.find((item) => item.kind === "project" && item.id === "project:1")?.subtitle, "New creator");
  });
});
