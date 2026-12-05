import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalStamp, cleanCodeSnippet, confineScreenTime, dedupeScreenItems, preserveScreenEvidence } from './screen-evidence';
import { normalizeChunkResult, normalizeScreenItems } from './gemini';
import { mergeChunkResults } from './merge-results';
import { buildVideoOutline, mergeProjectOutline, outlinePromptBlock } from './project-outline';
import { extractOutlineArtifacts, ARTIFACTS_VERSION } from './outline-artifacts';

test('canonical whole-video stamps preserve instants and ranges across the hour boundary', () => {
  assert.equal(canonicalStamp('00:10:00'), '10:00');
  assert.equal(canonicalStamp('HH:10:09'), '10:09');
  assert.equal(canonicalStamp('76:48'), '01:16:48');
  assert.equal(canonicalStamp('01:10:09'), '01:10:09');
  assert.equal(canonicalStamp('805s'), '13:25');
  assert.equal(canonicalStamp('00:00:03 - 00:00:08'), '00:03 - 00:08');
  assert.equal(canonicalStamp('garbage'), 'garbage');
  assert.equal(canonicalStamp(''), '');
});

test('code cleaner removes real control bytes but keeps literal escapes and indentation', () => {
  assert.equal(cleanCodeSnippet('  const x = "\\u0001";\n\treturn x;\u0001'), '  const x = "\\u0001";\n\treturn x;');
});

test('only explicit editor gutters are stripped; real leading numbers survive', () => {
  assert.equal(cleanCodeSnippet('1 | import x;\n2 |   return x;'), 'import x;\n  return x;');
  assert.equal(cleanCodeSnippet('1 + 2\n2 ** 3'), '1 + 2\n2 ** 3');
  assert.equal(cleanCodeSnippet('1 | 2'), '1 | 2');
  assert.equal(cleanCodeSnippet('1 // ambiguous editor text'), '1 // ambiguous editor text');
});

test('terminal prompts are removed on every command line and raw evidence is retained', () => {
  const input = 'user@host:~/app$ bun install\nPS C:\\app> bun dev';
  const [item] = normalizeScreenItems([{ kind: 'command', content: input, timestamp: '00:00:04' }]);
  assert.equal(item?.content, 'bun install\nbun dev');
  assert.equal(item?.rawContent, input);
});

test('browser subscription code is never a shell command, and genuine APIs survive', () => {
  const result = normalizeScreenItems([
    { kind: 'command', language: 'javascript', content: 'document.getElementById("sub-button").click()', timestamp: '00:02' },
    { kind: 'command', language: 'bash', content: 'SUBSCRIBE news', timestamp: '00:03' },
    { kind: 'code', filePath: 'button.ts', content: 'channel.subscribe()', timestamp: '00:04' },
    { kind: 'code', screenContext: 'channel_chrome', content: 'subscribe animation', timestamp: '00:05' },
  ]);
  assert.deepEqual(result.map((x) => x.kind), ['code', 'command', 'code', 'ui']);
  const artifacts = extractOutlineArtifacts({ screenItems: result });
  assert.deepEqual(artifacts.codeSnippets.map((x) => x.code), ['document.getElementById("sub-button").click()', 'SUBSCRIBE news', 'channel.subscribe()']);
  assert.equal(artifacts.codeSnippets[0]?.kind, 'code');
});

test('nearby cross-kind duplicates collapse without deleting file, case, comment or later-state differences', () => {
  const base = { kind: 'code', filePath: 'a.css', language: 'css', content: 'a { color: red; }', timestamp: '00:02' };
  const items = dedupeScreenItems([
    base, { ...base, kind: 'config', timestamp: '00:04' },
    { ...base, filePath: 'b.css', timestamp: '00:05' },
    { ...base, content: 'A { color: red; }', timestamp: '00:06' },
    { ...base, content: 'a { color: red; } /* note */', timestamp: '00:07' },
    { ...base, timestamp: '02:00' },
    { ...base, phase: 'demo' as const, timestamp: '02:01' },
  ]);
  assert.equal(items.length, 6);
  assert.equal(items[1]?.filePath, 'b.css');
  assert.equal(items[4]?.timestamp, '02:00');
});

test('identical strings with different whitespace are not falsely merged', () => {
  const base = { kind: 'code', filePath: 'a.ts', timestamp: '00:01', content: 'const x = "a  b";' };
  assert.equal(dedupeScreenItems([base, { ...base, content: 'const x = "a b";', timestamp: '00:02' }]).length, 2);
});

test('demo and partial build states survive normalization, merge, outline and query-ranked chat', () => {
  const first = normalizeChunkResult({ screenItems: [
    { kind: 'code', title: 'Preview', content: 'const Username = "finished";', filePath: 'page.tsx', phase: 'demo', scope: 'block', screenContext: 'editor', timestamp: '00:00:19' },
    { kind: 'command', title: 'Create', content: 'bunx create-next-app', timestamp: '03:04' },
  ] });
  const second = normalizeChunkResult({ screenItems: [
    { kind: 'code', title: 'Username build', content: '<span>{username}</span>', filePath: 'page.tsx', phase: 'build', scope: 'line', screenContext: 'editor', timestamp: '00:05:35' },
  ] });
  first.window = { start: 0, end: 300 };
  second.window = { start: 300, end: 600 };
  const merged = mergeChunkResults([first, second]);
  assert.ok(merged);
  assert.deepEqual(merged.screenItems?.map((x) => x.timestamp), ['00:19', '03:04', '05:35']);
  const video = buildVideoOutline({ title: 'Username tutorial', screenItems: merged.screenItems ?? [], durationSeconds: 600 });
  assert.equal(video.artifactsVersion, ARTIFACTS_VERSION);
  assert.equal(video.codeSnippets?.length, 3);
  assert.equal(video.codeSnippets?.[0]?.phase, 'demo');
  assert.equal(video.codeSnippets?.[2]?.scope, 'line');
  const project = mergeProjectOutline(null, 'video', video);
  const prompt = outlinePromptBlock(project.outline, 'username');
  assert.ok(prompt.includes('PREVIEW ONLY — not an implementation step.'));
  assert.ok(prompt.includes('scope=line'));
  assert.ok(prompt.includes('<span>{username}</span>'));
});

test('unrelated files and preview states are not linked as an error follow-up', () => {
  const artifacts = extractOutlineArtifacts({ screenItems: [
    { kind: 'error_log', filePath: 'schema.ts', content: 'ZodError: username required', timestamp: '10:00' },
    { kind: 'code', filePath: 'page.tsx', content: 'return <div />', timestamp: '10:10' },
    { kind: 'code', filePath: 'schema.ts', phase: 'demo', content: 'username: z.string()', timestamp: '10:20' },
  ] });
  assert.equal(artifacts.observedErrors[0]?.followUp, undefined);
});

test('invalid or out-of-window screen times remain saved but never become guessed proof', () => {
  const item = confineScreenTime({ timestamp: '00:19', content: 'preview' }, { start: 300, end: 600 });
  assert.equal(item.timestamp, '');
  assert.equal(item.rawTimestamp, '00:19');
  assert.equal(item.timingStatus, 'unverified');
  assert.equal(item.content, 'preview');
  assert.equal(confineScreenTime({ timestamp: '00:05:35' }, { start: 300, end: 600 }).timestamp, '05:35');
});

test('writing-up output cannot replace, remove or invent watched screen items', () => {
  const source = normalizeChunkResult({ screenItems: [{ kind: 'code', content: 'const x = 1;', timestamp: '00:03' }] });
  const rewritten = normalizeChunkResult({ screenItems: [{ kind: 'code', content: 'const x = 999;', timestamp: '00:01' }] });
  assert.deepEqual(preserveScreenEvidence(source, rewritten).screenItems, source.screenItems);
  assert.deepEqual(preserveScreenEvidence(normalizeChunkResult({ screenItems: [] }), rewritten).screenItems, []);
});