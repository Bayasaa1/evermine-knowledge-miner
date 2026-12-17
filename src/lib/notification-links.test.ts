import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveNotificationHref, type NotificationLinkInput } from "./notification-links";
const tree = readFileSync("src/routeTree.gen.ts", "utf8");
const id = "12345678-1234-4321-8234-123456789abc";
function check(input: NotificationLinkInput, href: string) {
  const result = resolveNotificationHref(input);
  assert.equal(result.href, href, JSON.stringify(input));
  assert.ok(tree.includes("'" + result.to + "': typeof"), result.to);
  let path = result.to as string;
  for (const [key, value] of Object.entries(result.params ?? {}))
    path = path.replace("$" + key, value);
  assert.equal(path + (result.search ? "?" + new URLSearchParams(result.search) : ""), href);
}
for (const [kinds, href] of Object.entries({
  "chat dm room_message room_turn": "/chats/" + id,
  "assistant agent_run agent_approval": "/chats/assistant",
  "post comment like reply": "/community",
  "follower friend user": "/u/alice",
  "creator_update mind_update mind persona project mining_done": "/project/" + id,
  video: "/?video=" + id + "&project=" + id,
  "mining_running mining_queued mining_paused mining_paused_quota mining_paused_user mining_error mining_abandoned":
    "/mining",
  "missing_key setup_key quota": "/keys",
  connector: "/settings?panel=connectors",
  "purchase subscription payout earnings": "/settings?panel=earnings",
  "system unknown": "/",
}))
  for (const kind of kinds.split(" "))
    test("notification " + kind, () => {
      check(
        {
          kind,
          roomId: id,
          actorHandle: "alice",
          projectId: id,
          videoId: id,
          mindId: "persona:" + id,
        },
        href,
      );
      for (const bad of [null, "../bad"]) {
        const input = {
          kind,
          roomId: bad,
          actorHandle: bad,
          videoId: bad,
          projectId: bad,
          mindId: bad,
        };
        check(
          input,
          href.startsWith("/project/")
            ? "/profile"
            : href.startsWith("/u/")
              ? "/profile"
              : href.includes(id) && href.startsWith("/chats/")
                ? "/chats"
                : kind === "video"
                  ? "/"
                  : href,
        );
      }
      if (href.startsWith("/project/"))
        check({ kind, deleted: true, projectId: id, mindId: id }, "/profile");
      if (href === "/community") check({ kind, deleted: true }, "/community");
    });
test("mind formats and legacy routes", () => {
  for (const prefix of ["persona:", "project:", ""]) {
    const mindId = prefix + id;
    const expected = (prefix === "persona:" ? "/persona/" : "/project/") + id;
    check({ kind: "creator_update", mindId }, expected);
    check({ href: "/?mind=" + encodeURIComponent(mindId) }, expected);
  }
  for (const href of ["/explore", "//evil", "https://evil", "/?mind=persona:bad", "/missing"])
    check({ href }, "/");
  for (const href of [
    "/auth",
    "/search",
    "/creator",
    "/settings",
    "/keys",
    "/profile",
    "/mining",
    "/community",
  ])
    check({ href }, href);
});

test("old notifications retain saved and persona intent", () => {
  check({ href: "/vaults" }, "/profile");
  for (const path of ["/vaults", "/profile"]) {
    check({ href: path + "?tab=saved" }, "/profile?tab=saved");
    check({ href: path + "?create=persona" }, "/profile?tab=personas&create=persona");
  }
});
