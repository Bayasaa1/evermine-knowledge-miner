import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { runNativeUpload } from "./native-upload-flow";
import type { ExtractedPart } from "./video-extract";

function fixture(statuses = [200], audioSkipped = false) {
  const calls: string[] = [];
  const requests: Record<string, unknown>[] = [];
  const waits: number[] = [];
  const reports: string[] = [];
  const categories: string[] = [];
  const percents: number[] = [];
  let warnings = 0;
  let requestIndex = 0;
  const options: Parameters<typeof runNativeUpload>[0] = {
    file: new File(["video"], "sample.mp4"), userId: "owner", personaId: "persona", projectId: "project",
    title: "Sample", durationSec: 600, sourceType: "camera_record", category: "robot", language: "en", thumbnail: null,
    startMining: async ({ data }) => {
      calls.push("start"); categories.push(data.category);
      assert.equal(data.storagePath, "owner/project/video.mp4");
      return { jobId: "job", plan: [{ index: 0, startSec: 0, endSec: 300 }, { index: 1, startSec: 300, endSec: 600 }] };
    },
    reportError: async ({ data }) => { reports.push(`${data.jobId}:${data.message}`); },
    onUploadProgress: () => {}, onExtractProgress: () => {},
    onMinePart: (index) => { calls.push(`mine:${index}`); },
    onMineProgress: (percent) => { percents.push(percent); },
    onAudioSkipped: () => { warnings++; },
  };
  const deps: NonNullable<Parameters<typeof runNativeUpload>[1]> = {
    upload: async (_file, _thumbnail, userId, projectId) => {
      calls.push("upload"); assert.equal(userId, "owner"); assert.equal(projectId, "project");
      return { videoId: "video", storagePath: "owner/project/video.mp4", thumbnailPath: "owner/project/poster.jpg" };
    },
    extract: async function* (_file, _progress, plan): AsyncGenerator<ExtractedPart> {
      calls.push("extract");
      for (const window of plan ?? []) yield { ...window, frames: [{ t: window.startSec + 1, jpeg: "frame" }], audioWav: audioSkipped ? null : "sound", audioSkipped };
    },
    request: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      const status = statuses[requestIndex++] ?? 200;
      return new Response(JSON.stringify(status === 200 ? {} : { error: "failed" }), { status });
    },
    wait: async (ms) => { waits.push(ms); },
  };
  return { options, deps, calls, requests, waits, reports, categories, percents, warnings: () => warnings };
}

describe("shared native upload flow", () => {
  test("preserves the selected creation category for upload and record", async () => {
    for (const sourceType of ["native_upload", "camera_record"] as const) {
      const f = fixture();
      await runNativeUpload({ ...f.options, sourceType }, f.deps);
      assert.deepEqual(f.categories, ["robot"]);
      assert.equal(f.requests[0]?.["sourceType"], sourceType);
      assert.deepEqual(f.calls, ["upload", "start", "extract", "mine:0", "mine:1"]);
      assert.deepEqual(f.percents, [50, 100]);
      assert.equal(f.requests[0]?.["thumbnailPath"], "owner/project/poster.jpg");
    }
  });
  test("retries a failed checkpoint at most three times with awaited backoff", async () => {
    const f = fixture([500, 500, 500]);
    await assert.rejects(runNativeUpload(f.options, f.deps), /failed/);
    assert.equal(f.requests.length, 3);
    assert.deepEqual(f.waits, [15000, 30000]);
    assert.deepEqual(f.reports, ["job:failed"]);
    assert.deepEqual(f.percents, []);
  });
  test("never retries a missing or conflicting job", async () => {
    for (const status of [404, 409]) {
      const f = fixture([status]);
      await assert.rejects(runNativeUpload(f.options, f.deps), /failed/);
      assert.equal(f.requests.length, 1);
      assert.deepEqual(f.waits, []);
    }
  });
  test("warns once for skipped audio while continuing both parts", async () => {
    const f = fixture([200, 200], true);
    await runNativeUpload(f.options, f.deps);
    assert.equal(f.warnings(), 1);
    assert.equal(f.requests.length, 2);
    assert.equal(f.requests[0]?.["audioWav"], null);
    assert.deepEqual(f.percents, [50, 100]);
  });
  test("successful audio emits no skipped warning", async () => {
    const f = fixture();
    await runNativeUpload(f.options, f.deps);
    assert.equal(f.warnings(), 0);
    assert.equal(f.requests[0]?.["audioWav"], "sound");
  });
  test("extraction failures are recorded against the created job", async () => {
    const f = fixture();
    // eslint-disable-next-line require-yield
    const extract: typeof f.deps.extract = async function* () { throw new Error("decode failed"); };
    await assert.rejects(runNativeUpload(f.options, { ...f.deps, extract }), /decode failed/);
    assert.deepEqual(f.reports, ["job:decode failed"]);
    assert.equal(f.requests.length, 0);
  });
});