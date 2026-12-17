import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { UX } from "./ux-copy";
import { canClearBacklog } from "./mining-backlog";
import { displayMeters } from "./usage-display";

const source = (file: string) =>
  readFileSync(new URL("../" + file + ".tsx", import.meta.url), "utf8");
const component = (file: string) => source("components/" + file);
const route = (file: string) => source("routes/" + file);

test("English, Mongolian and Korean UX labels have the same non-empty keys", () => {
  for (const copy of [UX.mn, UX.ko]) {
    assert.deepEqual(Object.keys(copy).sort(), Object.keys(UX.en).sort());
    assert.ok(Object.values(copy).every((value) => value.trim() && !value.includes("?")));
  }
});

test("empty and active-only queues cannot clear backlog, both pause modes remain cancellable", () => {
  assert.equal(canClearBacklog([]), false);
  assert.equal(canClearBacklog([{ status: "running" }, { status: "done" }]), false);
  for (const status of ["queued", "waiting", "paused_quota", "paused_user", "error"])
    assert.equal(canClearBacklog([{ status }]), true);
  assert.match(component("mining-monitor"), /live.length > 0 && [^}]+t.refreshing/);
  assert.match(component("mining-master-controls"), /disabled=\{!canCancel/);
});

test("partial usage responses cannot replace totals or break provider and role formatting", () => {
  for (const bad of [null, undefined, {}, { totalCalls: NaN }])
    assert.equal(displayMeters(bad), null);
  const m = displayMeters(
    JSON.parse(
      '{"totalCalls":3,"providers":[null,{"provider":"gemini"}],"byRoleToday":[null,{"role":"chat"}],"totalCost":null}',
    ),
  );
  assert.equal(m?.totalCalls, 3);
  assert.equal(m?.totalCost.toFixed(2), "0.00");
  assert.equal(m?.providers[0]?.cost.toFixed(2), "0.00");
  assert.equal(m?.byRoleToday[0]?.tokens, 0);
  assert.match(component("token-history"), /Array.isArray\(rows\)/);
  assert.match(component("ai-keys-card"), /Number.isFinite\(row.spendUsd\)/);
});

test("room waits for clipboard success and provides manual selection on denial", () => {
  const room = route("chats.$roomId");
  assert.match(
    room,
    /await navigator.clipboard.writeText[^}]+toast.success[^]+?catch [^]+?select\(\);[^]+?toast.error/,
  );
  assert.match(room, /id="room-code" readOnly/);
  assert.match(room, /mx-auto flex w-full/);
  assert.match(room, /<details[^]+?exportRoom[^]+?deleteRoom[^]+?<\/details>/);
  for (const view of [room, route("chats.assistant")])
    assert.doesNotMatch(view, /LanguageSelector/);
});

test("connector creation and presets both focus the scrolled name, permissions remain visible", () => {
  const hub = component("connectors-hub");
  assert.equal(hub.match(/focusName\(\);/g)?.length, 2);
  assert.match(hub, /scrollIntoView[^]+?focus\(\{ preventScroll: true/);
  assert.match(
    hub,
    /<details[^]+?t.authType[^]+?t.hmacHint[^]+?t.execModeTrusted[^]+?<\/details>[^]+?c.autoApprove/,
  );
});

test("only an explicit missing social record becomes a route-level 404", () => {
  for (const file of ["u.$handle", "persona.$id", "project.$id"]) {
    assert.match(route(file), /if \(page === null\) throw notFound\(\);/);
    assert.match(route(file), /notFoundComponent: SocialPageNotFound/);
  }
  const query = readFileSync(new URL("./social-page.ts", import.meta.url), "utf8");
  assert.match(query, /retry: false/);
  assert.match(query, /page === undefined\) throw new Error/);
});

test("settings destinations, guest CTA and responsive persona creation", () => {
  const settings = route("settings");
  for (const label of ["Edit Profile", "Password & Security", 'tab: "saved"'])
    assert.ok(settings.includes(label));
  assert.match(route("vaults"), /throw redirect\(\{\s*to:\s*"\/profile",\s*search,\s*replace:\s*true/);
  assert.match(route("profile"), /validateSearch[^]+?tab === "saved"[^]+?<SavedMinds/);
  assert.match(component("notification-center"), /!isAuthenticated && <Link[^>]+to="\/auth"/);
  assert.match(
    component("vault-hub"),
    /flex-col\b[^]+?min-h-10[^]+?min-h-10[^]+?min-h-10/,
  );
});

test("payout wallets share one save action and reject incomplete pages before state updates", () => {
  const payment = component("crypto-payment-settings");
  const wallets = payment.split("export function MyCryptoSubscriptions")[0]!;
  assert.match(wallets, /<details key=\{network\}/);
  assert.equal(wallets.match(/void persist\(\)/g)?.length, 1);
  assert.match(payment, /Array.isArray\(r\?.rows\)[^]+?setRows\(old/);
  assert.match(payment, /Array.isArray\(result\?.targets\)[^]+?setTargets\(old/);
});

test("primary task actions precede technical controls and trusted warnings precede Run", () => {
  const chat = route("chats.assistant");
  assert.equal(chat.match(/setMode\("task"\)/g)?.length, 1);
  assert.match(chat, /<details[^]+?modelOverride[^]+?manageKeys[^]+?<\/details>/);
  assert.match(
    component("agent-runner"),
    /<textarea[^]+?autoRunConnectors[^]+?t.running : t.run[^]+?<details[^]+?OperatorMindSelector[^]+?t.history[^]+?t.connectors/,
  );
});

test("guided setup keeps a single progress indicator and Gemini first", () => {
  assert.doesNotMatch(route("creator"), /\{t.dashboard\}/);
  assert.doesNotMatch(component("guided-studio"), /position \+ 1/);
  assert.match(component("create-wizard"), /renderCategory\("knowledge"\)[^]+?<details/);
  assert.match(component("ai-keys-card"), /Gemini .*recommended[^]+?<details[^]+?t.addPaid/);
  assert.match(route("keys"), /<details[^]+?<AiRolesCard/);
  assert.match(component("saved-minds"), /<details[^]+?t.view[^]+?t.fix/);
});
