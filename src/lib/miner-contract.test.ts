import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeChunkResult, normalizeScreenItems } from './gemini';
import { cleanCodeSnippet, preserveScreenEvidence } from './screen-evidence';
import { mergeChunkResults } from './merge-results';
import { buildVideoOutline, mergeProjectOutline, normalizeLessons, outlinePromptBlock } from './project-outline';
import { extractOutlineArtifacts } from './outline-artifacts';

for (const [raw, expected] of [
  ['postgres=# explain select id from grades;', 'explain select id from grades;'],
  ['app_db=> SELECT 1;', 'SELECT 1;'],
  ['mysql> SELECT 2;', 'SELECT 2;'],
  ['sqlite> .schema', '.schema'],
  ['ghci> :type map', ':type map'],
  ['>>> print(1)', 'print(1)'],
  ['python>>> print(2)', 'print(2)'],
  ['node> process.version', 'process.version'],
  ['127.0.0.1:6379> SUBSCRIBE news', 'SUBSCRIBE news'],
] as const) test(`REPL cleaning preserves entered command: ${raw}`, () => {
  const [item] = normalizeScreenItems([{ kind: 'command', timestamp: '05:30', content: raw }]);
  assert.equal(item?.content, expected);
  assert.equal(item?.rawContent, raw);
  assert.equal(extractOutlineArtifacts({ screenItems: [item] }).codeSnippets[0]?.code, expected);
});

test('code operators and legitimate marker commands are never removed by prompt cleaning', () => {
  assert.equal(cleanCodeSnippet('x >= 1;\n[TEST]\n/marker Start C', true), 'x >= 1;\n[TEST]\n/marker Start C');
  assert.equal(extractOutlineArtifacts({ screenItems: [{ kind: 'command', content: '/marker Start C', timestamp: '08:46' }] }).codeSnippets[0]?.code, '/marker Start C');
});

test('missing metadata defaults to honest unknown while explicit demo metadata survives', () => {
  const [missing, demo] = normalizeScreenItems([{ content: 'x' }, { content: 'y', phase: 'demo', scope: 'line', screenContext: 'editor' }]);
  assert.equal(missing?.phase, 'unknown');
  assert.equal(missing?.scope, 'unknown');
  assert.equal(missing?.screenContext, 'unknown');
  assert.equal(demo?.phase, 'demo');
  assert.equal(demo?.scope, 'line');
});

test('descriptive placeholders remain saved but cannot become executable code', () => {
  const items = normalizeScreenItems([{ kind: 'code', language: 'typescript', content: 'Refactoring instructions visible in slide', timestamp: '05:47' }]);
  assert.equal(items[0]?.content, 'Refactoring instructions visible in slide');
  assert.equal(items[0]?.evidenceStatus, 'unverified');
  assert.equal(extractOutlineArtifacts({ screenItems: items }).codeSnippets.length, 0);
  assert.equal(extractOutlineArtifacts({ screenItems: [{ kind: 'code', language: 'typescript', content: 'const text = "Refactoring instructions visible in slide";', timestamp: '05:47' }] }).codeSnippets.length, 1);
});

test('flat legacy lessons are rescued and explicit nested lessons take precedence', () => {
  const rescued = normalizeChunkResult({ lessons: [], gotchas: ['index cost differs'], recommendations: ['inspect the plan'] });
  assert.deepEqual(rescued.lessons?.gotchas, ['index cost differs']);
  assert.deepEqual(rescued.lessons?.recommendations, ['inspect the plan']);
  assert.deepEqual(normalizeChunkResult({ gotchas: ['legacy'], lessons: { gotchas: ['nested'] } }).lessons?.gotchas, ['nested']);
});

test('unresolved code-review problems survive normalize merge outline and chat without fake fixes', () => {
  const first = normalizeChunkResult({ lessons: { mistakes: [{ timestamp: '00:30', mistake: 'Reviewed code leaks memory', cause: '', fix: '' }] } });
  first.window = { start: 0, end: 300 };
  const second = normalizeChunkResult({ lessons: { mistakes: [{ timestamp: '05:30', mistake: 'Reviewed pointer freed twice', cause: 'dangling pointer', fix: 'set pointer to NULL' }] } });
  second.window = { start: 300, end: 600 };
  const merged = mergeChunkResults([first, second]);
  assert.ok(merged);
  assert.equal(merged.lessons?.mistakes.length, 1);
  assert.equal(merged.lessons?.unresolvedProblems?.[0]?.fix, '');
  const video = buildVideoOutline({ title: 'Code review', lessons: merged.lessons ?? normalizeLessons({}) });
  assert.equal(video.unresolvedProblems?.[0]?.mistake, 'Reviewed code leaks memory');
  const block = outlinePromptBlock(mergeProjectOutline(null, 'review', video).outline, 'memory');
  assert.ok(block.includes('UNRESOLVED PROBLEMS'));
  assert.ok(block.includes('Fix: set pointer to NULL'));
  assert.ok(!block.includes('Fix: Not addressed'));
});

test('placeholder fix prose cannot be promoted to a verified correction', () => {
  const lessons = normalizeLessons({ mistakes: [{ mistake: 'bad pointer', fix: 'Not addressed in clip' }] });
  assert.equal(lessons.mistakes.length, 0);
  assert.equal(lessons.unresolvedProblems?.[0]?.fix, '');
});

test('subtitle input becomes canonical transcript and survives multiple chunks with original wording', () => {
  const first = normalizeChunkResult({ subtitle: [{ timestamp: '00:10', speech: 'First exact words', speaker: 'Teacher', role: 'primary' }] });
  const second = normalizeChunkResult({ subtitle: [], transcript: [{ timestamp: '05:10', speech: 'Second exact words', speaker: 'Teacher', role: 'primary' }] });
  first.window = { start: 0, end: 300 };
  second.window = { start: 300, end: 600 };
  const result = mergeChunkResults([first, second]);
  assert.deepEqual(result?.transcript.map((x) => x.speech), ['First exact words', 'Second exact words']);
  assert.deepEqual(result?.transcript.map((x) => x.speaker), ['Teacher', 'Teacher']);
});

test('explicit steps preserve full text and preview phase; nearby commands do not create recipes', () => {
  const long = 'x'.repeat(1200);
  const artifacts = extractOutlineArtifacts({ screenItems: [
    { kind: 'lesson', timestamp: '00:10', phase: 'demo', steps: ['first', long] },
    { kind: 'command', timestamp: '00:20', content: 'pwd' },
    { kind: 'command', timestamp: '00:25', content: 'ls' },
  ] });
  assert.equal(artifacts.actionableSteps.length, 1);
  assert.equal(artifacts.actionableSteps[0]?.phase, 'demo');
  assert.equal(artifacts.actionableSteps[0]?.steps[1], long);
});

test('lesson storage no longer truncates later evidenced advice or repeated problems with different fixes', () => {
  const recommendations = Array.from({ length: 80 }, (_, i) => `Observed advice ${i}`);
  const lessons = normalizeLessons({ recommendations, mistakes: [{ mistake: 'same error', fix: 'fix A' }, { mistake: 'same error', fix: 'fix B' }] });
  const video = buildVideoOutline({ title: 'Complete lesson', lessons });
  assert.equal(video.recommendations.length, 80);
  const merged = mergeChunkResults([normalizeChunkResult({ lessons }), normalizeChunkResult({ lessons })]);
  assert.equal(merged?.lessons?.mistakes.length, 2);
});

test('writing-up cannot erase lessons or invent questions and knowledge', () => {
  const source = normalizeChunkResult({ lessons: { recommendations: ['inspect the actual plan'] }, qaPairs: [] });
  const rewritten = normalizeChunkResult({ lessons: {}, qaPairs: [{ question: 'invented question', answer: 'invented answer' }], knowledgeNodes: [{ concept_title: 'invented fact', confidence_score: 1 }] });
  const kept = preserveScreenEvidence(source, rewritten);
  assert.deepEqual(kept.lessons?.recommendations, ['inspect the actual plan']);
  assert.deepEqual(kept.qaPairs, []);
  assert.deepEqual(kept.knowledgeNodes, []);
});