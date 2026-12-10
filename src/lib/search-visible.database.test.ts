import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env['VITE_SUPABASE_URL'];
const key = process.env['VITE_SUPABASE_PUBLISHABLE_KEY'];
type Row = { id: string; title: string; kind: string; published: boolean };
async function read(path: string, body?: object): Promise<Row[]> {
  assert.ok(url && key);
  const response = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, 'Content-Type': 'application/json' },
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  });
  assert.equal(response.status, 200);
  return await response.json() as Row[];
}
test("search finds a published project beyond the first 24 rows before paging", { skip: !url || !key }, async () => {
  const [older] = await read('projects?select=id,title&published=eq.true&order=created_at.desc,id.desc&offset=24&limit=1');
  assert.ok(older, "fixture requires at least 25 visible published projects");
  const results = await read('rpc/search_visible_entities', { _query: older.title, _kind: 'projects', _offset: 0 });
  assert.ok(results.some(row => row.id === `project:${older.id}`));
});
test("search pagination is bounded and respects the selected kind and visibility", { skip: !url || !key }, async () => {
  const first = await read('rpc/search_visible_entities', { _query: '', _kind: 'projects', _offset: 0 });
  const second = await read('rpc/search_visible_entities', { _query: '', _kind: 'projects', _offset: 24 });
  assert.equal(first.length, 25);
  assert.ok(first.every(row => row.kind === 'projects'));
  assert.ok(!second.some(row => first.slice(0,24).some(old => old.id === row.id)));
  const ids = first.map(row => row.id.slice(8)).join(',');
  const visible = await read(`projects?select=id,published&id=in.(${ids})`);
  assert.equal(visible.length, first.length);
  assert.ok(visible.every(row => row.published === true));
});