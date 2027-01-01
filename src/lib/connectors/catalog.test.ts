import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, filterApps, groups } from "./catalog";
import { CONNECTOR_PRESETS } from "./presets";

test("marketplace covers all transports with unique names and localized descriptions", () => {
  assert.equal(new Set(catalog.map((a) => a.preset.name)).size, catalog.length);
  assert.deepEqual(
    new Set(catalog.map((a) => a.preset.id)),
    new Set(CONNECTOR_PRESETS.map((p) => p.id)),
  );
  for (const app of catalog) {
    assert.ok(groups[app.group]);
    assert.equal(app.copy.length, 3);
    assert.ok(app.copy.every(Boolean));
  }
});
test("search supports tasks, app names and category intersection", () => {
  assert.equal(filterApps("drive google", 0)[0]?.preset.name, "Google Drive");
  assert.equal(filterApps(" DWG ", 2)[0]?.preset.name, "Autodesk AutoCAD");
  assert.equal(filterApps("хүснэгт", 0)[0]?.preset.name, "Google Sheets");
  assert.equal(filterApps("Gmail", 1).length, 0);
  assert.equal(filterApps("  ", -1).length, catalog.length);
});
