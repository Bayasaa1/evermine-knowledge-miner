import { test } from "node:test";
import assert from "node:assert/strict";
import { extractOutlineArtifacts, formatTimestamp, minedEvidence, parseTimestampSeconds } from "./outline-artifacts";
import { buildVideoOutline, mergeProjectOutline, outlinePromptBlock } from "./project-outline";

test("timestamps in any saved format normalize to one standard", () => {
  assert.equal(parseTimestampSeconds("76:48"), 4608);
  assert.equal(formatTimestamp(parseTimestampSeconds("76:48")), "01:16:48");
  assert.equal(formatTimestamp(parseTimestampSeconds("01:16:48")), "01:16:48");
  assert.equal(parseTimestampSeconds("4600s"), 4600);
  assert.equal(parseTimestampSeconds("garbage"), -1);
});

test("on-screen code is kept verbatim and nearby duplicates are dropped", () => {
  const conf = "http {\n  server {\n    listen 8080;\n  }\n}";
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "code", language: "nginx", title: "Server", content: conf, timestamp: "20:05" },
    { kind: "code", language: "nginx", title: "Dup", content: conf, timestamp: "20:07" },
    { kind: "text", language: "", title: "Slide", content: "Agenda", timestamp: "00:08" },
  ] });
  assert.equal(a.codeSnippets.length, 1);
  assert.equal(a.codeSnippets[0]?.code, conf);
  assert.equal(a.codeSnippets[0]?.timestamp, "20:05");
});

test("frame-suffixed stamps inside a short video read as minutes:seconds", () => {
  const a = extractOutlineArtifacts({
    screenItems: [{ kind: "code", language: "shell", title: "x", content: "nginx -s stop", timestamp: "20:05:00" }],
    knowledgeNodes: [{ concept_title: "End", timestamp_start: "40:00", timestamp_end: "41:00", confidence_score: 0.9 }],
  });
  assert.equal(a.codeSnippets[0]?.timestamp, "20:05");
});

test("step lists from non-code videos become ordered steps", () => {
  const a = extractOutlineArtifacts({ screenItems: [{ kind: "lesson", title: "Recipe", content: "", steps: ["Sear", "Rest", "Slice"], timestamp: "03:00" }] });
  assert.deepEqual(a.actionableSteps[0]?.steps, ["Sear", "Rest", "Slice"]);
});

test("chapters span the whole video and skip guess-level or guest nodes", () => {
  const nodes = Array.from({ length: 40 }, (_, i) => ({ concept_title: `Topic ${i}`, timestamp_start: formatTimestamp(i * 90), confidence_score: 0.95 }));
  nodes.push({ concept_title: "Guest context: aside", timestamp_start: "00:30", confidence_score: 0.95 });
  nodes.push({ concept_title: "Guess", timestamp_start: "00:45", confidence_score: 0.5 });
  const a = extractOutlineArtifacts({ knowledgeNodes: nodes });
  assert.ok(a.chapters.length >= 3);
  assert.equal(a.chapters[0]?.title, "Topic 0");
  assert.ok((a.chapters.at(-1)?.seconds ?? 0) >= 2700);
  assert.ok(!a.chapters.some((c) => c.title.startsWith("Guest") || c.title === "Guess"));
});

test("saved vault payloads are read through their result wrapper", () => {
  assert.equal(minedEvidence({ result: { screenItems: [{ a: 1 }] } }).screenItems.length, 1);
});

test("chat receives verbatim code for a matching question, after the fixes", () => {
  const video = buildVideoOutline({ title: "NginX", screenItems: [{ kind: "code", language: "nginx", title: "Proxy", content: "location / { proxy_pass http://backend; }", timestamp: "30:00" }] });
  const { outline, videoKeywords } = mergeProjectOutline(null, "v", video);
  const block = outlinePromptBlock(outline, "how do I set proxy_pass?");
  assert.ok(block.includes("proxy_pass http://backend;"));
  assert.ok(Array.isArray(videoKeywords["v"]));
});

test("long videos keep every code block, step list and 5-minute chapter with no ceiling", () => {
  const screenItems = Array.from({ length: 150 }, (_, i) => ({ kind: "code", language: "nginx", title: `B${i}`, content: `server { listen ${1000 + i}; }`, timestamp: formatTimestamp(i * 60) }));
  screenItems.push({ kind: "code", language: "nginx", title: "Huge", content: "x\n".repeat(5000), timestamp: "02:30:00" });
  const knowledgeNodes = Array.from({ length: 200 }, (_, i) => ({ concept_title: `T${i}`, timestamp_start: formatTimestamp(i * 60), confidence_score: 0.9 }));
  const a = extractOutlineArtifacts({ screenItems, knowledgeNodes });
  assert.equal(a.codeSnippets.length, 151);
  assert.equal(a.codeSnippets.at(-1)?.code.length, "x\n".repeat(5000).trimEnd().length);
  assert.ok(a.chapters.length > 24, `chapters ${a.chapters.length}`);
});

test("short terminal commands are kept as commands, never dropped as noise", () => {
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "command", language: "bash", title: "Run", content: "ls", timestamp: "01:00" },
    { kind: "command", language: "bash", title: "Dev", content: "bun dev", timestamp: "01:10" },
  ] });
  assert.deepEqual(a.codeSnippets.map((c) => [c.code, c.kind]), [["ls", "command"], ["bun dev", "command"]]);
});

test("visible file path stays attached to its code", () => {
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "config", language: "nginx", title: "Proxy", content: "proxy_pass http://localhost:3000;", filePath: "/etc/nginx/nginx.conf", timestamp: "05:00" },
  ] });
  assert.equal(a.codeSnippets[0]?.filePath, "/etc/nginx/nginx.conf");
  assert.equal(a.codeSnippets[0]?.kind, "config");
});

test("on-screen errors are kept verbatim and paired with the next visible fix", () => {
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "error_log", title: "Crash", content: "Error: EADDRINUSE :::3000", timestamp: "02:00" },
    { kind: "command", title: "Free port", content: "kill -9 $(lsof -t -i:3000)", timestamp: "02:30" },
  ] });
  assert.equal(a.observedErrors[0]?.errorText, "Error: EADDRINUSE :::3000");
  assert.equal(a.observedErrors[0]?.followUp, "02:30 kill -9 $(lsof -t -i:3000)");
});

test("known video length decides frame-suffixed stamps even without other evidence", () => {
  const a = extractOutlineArtifacts({ screenItems: [{ kind: "code", title: "x", content: "npm run build", timestamp: "12:30:15" }], durationSeconds: 1800 });
  assert.equal(a.codeSnippets[0]?.timestamp, "12:30");
});

test("shell prompts are stripped from commands and file paths", () => {
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "command", title: "Init", content: "josh:cd Desktop", timestamp: "00:10" },
    { kind: "command", title: "Add", content: "user@mac:~/app$ bun install nanoid", timestamp: "00:20" },
  ] });
  assert.deepEqual(a.codeSnippets.map((c) => c.code), ["cd Desktop", "bun install nanoid"]);
});

test("unambiguous channel subscription pitches never become code", () => {
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "code", language: "javascript", title: "Like and subscribe", content: "button.onclick = subscribe()", timestamp: "02:13" },
  ] });
  assert.equal(a.codeSnippets.length, 0);
});

test("real subscription APIs and Redis commands survive channel UI filtering", () => {
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "code", language: "javascript", title: "Subscribe button", content: "channel.subscribe()", timestamp: "02:13" },
    { kind: "code", language: "javascript", title: "Subscribe to realtime changes", content: "observable.subscribe(x => console.log(x))", timestamp: "02:20" },
    { kind: "command", language: "bash", title: "Redis Pub/Sub", content: "SUBSCRIBE news", timestamp: "02:30" },
  ] });
  assert.deepEqual(a.codeSnippets.map((c) => c.code), [
    "channel.subscribe()",
    "observable.subscribe(x => console.log(x))",
    "SUBSCRIBE news",
  ]);
});

test("an error never pairs with a repeat of itself as its fix", () => {
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "error_log", title: "Zod", content: "ZodError: username required", timestamp: "10:00" },
    { kind: "code", title: "Echo", content: "ZodError: username required", timestamp: "10:01" },
    { kind: "code", title: "Fix", content: "username: z.string().min(1)", filePath: "schema.ts", timestamp: "10:30" },
  ] });
  assert.equal(a.observedErrors[0]?.followUp, "10:30 username: z.string().min(1)");
});

test("an intermediate state of a file survives its later full state", () => {
  const a = extractOutlineArtifacts({ screenItems: [
    { kind: "code", title: "a", content: "const a = 1;", filePath: "page.tsx", timestamp: "01:00" },
    { kind: "code", title: "b", content: "const a = 1;\nconst b = 2;", filePath: "page.tsx", timestamp: "02:00" },
  ] });
  assert.deepEqual(a.codeSnippets.map((c) => c.code), ["const a = 1;", "const a = 1;\nconst b = 2;"]);
});
