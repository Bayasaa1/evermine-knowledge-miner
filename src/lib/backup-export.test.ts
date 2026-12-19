import { test } from "node:test";
import assert from "node:assert/strict";

import {
  BACKUP_EXCLUDED,
  BACKUP_BUCKETS,
  BACKUP_MAX_PAGE,
  BACKUP_TABLES,
  backupTable,
  nextPageLimit,
  tableComplete,
} from "./backup-export";

test("the backup covers every mined-data table and filters each by its owner", () => {
  for (const name of [
    "projects",
    "project_content",
    "project_outlines",
    "project_concepts",
    "mining_jobs",
    "mind_vaults",
    "mind_versions",
    "mind_qa",
  ]) {
    const spec = backupTable(name);
    assert.ok(spec, `${name} must be exported`);
    assert.ok(spec.owner.length > 0 && spec.key.length > 0);
  }
  assert.equal(new Set(BACKUP_TABLES.map((t) => t.table)).size, BACKUP_TABLES.length);
});

test("the backup never includes stored keys or connection secrets", () => {
  for (const name of BACKUP_EXCLUDED) assert.equal(backupTable(name), undefined);
  assert.deepEqual(backupTable("robot_packages")?.omit, ["deploy_token"]);
  assert.deepEqual(backupTable("mining_jobs")?.omit, ["ai_credential"]);
  assert.deepEqual(backupTable("agent_runs")?.omit, ["lease_token"]);
  assert.equal(backupTable("anything_else"), undefined);
});

test("page size shrinks for heavy pages, grows for light ones and never reaches zero", () => {
  assert.equal(nextPageLimit(20, 9_000_000), 10);
  assert.equal(nextPageLimit(1, 9_000_000), 1);
  assert.equal(nextPageLimit(20, 100_000), 40);
  assert.equal(nextPageLimit(800, 100_000), BACKUP_MAX_PAGE);
  assert.equal(nextPageLimit(20, 3_000_000), 20);
});

test("a table is complete only when the rows written match a full count", () => {
  assert.equal(tableComplete(737, 737, 737), true);
  assert.equal(tableComplete(738, 737, 738), false);
  assert.equal(tableComplete(737, 737, 738), false);
  assert.equal(tableComplete(700, 737, 737), false);
});

test("backup discovery includes the supported legacy private video bucket", () => {
  assert.ok(BACKUP_BUCKETS.includes("user_media"));
  assert.ok(BACKUP_BUCKETS.includes("creator-videos"));
  assert.ok(BACKUP_BUCKETS.includes("room-media"));
});
