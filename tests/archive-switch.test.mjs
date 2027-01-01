// The station's archive switch (features.js) stops archive requests, not
// only the screens that show it.
import { test } from "node:test";
import assert from "node:assert/strict";

let requests = 0;
globalThis.fetch = async () => {
  requests++;
  return new Response("<rss></rss>", { status: 200 });
};

const { applySwitches } = await import("../features.js");
const { loadArchive } = await import("../archive.js");

test("switched off, the archive fetches nothing; back on, it loads", async () => {
  applySwitches(["archive"]);
  assert.equal(loadArchive({ force: true }), null);
  assert.equal(requests, 0);
  applySwitches([]);
  await loadArchive({ force: true });
  assert.ok(requests > 0);
});

test("a linked episode is looked for only while the archive may still list it", async () => {
  const { archiveSearching } = await import("../archive.js");
  // A list kept from last time, with this session's first load still out.
  const kept = { episodes: [{}], loading: false, loadedAt: 0 };
  assert.equal(archiveSearching(kept), true);
  assert.equal(archiveSearching({ ...kept, loadedAt: Date.now() }), false);
  // Switched off, nothing will come: not "Looking…" forever.
  applySwitches(["archive"]);
  assert.equal(archiveSearching({ episodes: [], loading: true, loadedAt: 0 }), false);
  applySwitches([]);
});
