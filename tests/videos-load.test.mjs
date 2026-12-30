// Loading the video collections (videos.js): each collection keeps its own
// state, so an empty one says so, a failing one shows its own error, and a
// further page that fails is marked rather than dropped silently.
import { test } from "node:test";
import assert from "node:assert/strict";

const WORLD_CAFE = "1876180529963365406";
const WXPN = "1874727417810648125";
// Each collection in full, and the places in them that can't be read.
const lists = {};
const failing = new Set();
// A page held back until the test lets it through.
const waits = {};
globalThis.fetch = async (url) => {
  const u = new URL(String(url));
  if (u.pathname.endsWith("config.json")) {
    return new Response(JSON.stringify({ video_cloud: { policy_key: "k" } }), { status: 200 });
  }
  const playlist = u.pathname.split("/").pop();
  const [offset, limit] = ["offset", "limit"].map((name) => Number(u.searchParams.get(name)));
  const reply = failing.has(offset) ? undefined : lists[playlist]?.slice(offset, offset + limit);
  const wait = waits[`${playlist}@${offset}`];
  if (wait) await wait;
  if (reply === undefined) return new Response("", { status: 500 });
  return new Response(JSON.stringify({ videos: reply }), { status: 200 });
};
const video = (id) => ({
  id: String(id),
  name: `Artist ${id} | Session`,
  tags: [],
  published_at: "2026-09-01T00:00:00Z",
});
const page = (from, n) => Array.from({ length: n }, (_, i) => video(from + i));

const { getVideos, loadMoreVideos, loadVideos } = await import("../videos.js");
const section = (playlist) => getVideos().sections.find((s) => s.playlist === playlist);
// A collection opened for the first time.
const opened = async (playlist, videos) => {
  lists[playlist] = [];
  await loadVideos({ force: true });
  lists[playlist] = videos;
  await loadVideos({ force: true });
};

test("a collection that fails shows its own error while the other plays on", async () => {
  lists[WORLD_CAFE] = page(1, 3);
  await loadVideos({ force: true });
  assert.equal(section(WORLD_CAFE).status, "live");
  assert.equal(section(WORLD_CAFE).videos.length, 3);
  assert.equal(section(WXPN).status, "error", "nothing to show, and it says so");
  assert.equal(section(WXPN).more, false, "nor any more to read");
  assert.equal(getVideos().complete, false, "so it is tried again soon");
});

test("an empty collection is empty, not loading forever", async () => {
  lists[WXPN] = [];
  await loadVideos({ force: true });
  assert.equal(section(WXPN).status, "live");
  assert.deepEqual(section(WXPN).videos, []);
});

test("a collection that fails to refresh keeps its list, marked as earlier", async () => {
  delete lists[WORLD_CAFE];
  await loadVideos({ force: true });
  assert.equal(section(WORLD_CAFE).status, "cache");
  assert.equal(section(WORLD_CAFE).videos.length, 3);
});

test("a further page that fails is marked, and can be tried again", async () => {
  lists[WORLD_CAFE] = page(1, 52); // more than a page
  failing.add(48);
  await loadVideos({ force: true });
  assert.equal(section(WORLD_CAFE).more, true);
  await loadMoreVideos(WORLD_CAFE);
  assert.equal(section(WORLD_CAFE).moreFailed, true);
  failing.clear();
  await loadMoreVideos(WORLD_CAFE);
  assert.equal(section(WORLD_CAFE).moreFailed, false);
  assert.equal(section(WORLD_CAFE).videos.length, 52);
  assert.equal(section(WORLD_CAFE).more, false);
});

test("a refresh while a further page loads leaves no gap and keeps the list", async () => {
  // The WXPN collection, empty until now, gains a full history.
  await opened(WXPN, page(1, 200));
  await loadMoreVideos(WXPN);
  assert.equal(section(WXPN).videos.length, 192, "48, then 144");
  // The last page is slow; meanwhile the app refreshes the first page.
  let release;
  waits[`${WXPN}@192`] = new Promise((resolve) => (release = resolve));
  const last = loadMoreVideos(WXPN);
  // The refresh waits its turn, then reads as far as the page reached.
  const refresh = loadVideos({ force: true });
  release();
  await last;
  await refresh;
  assert.equal(section(WXPN).videos.length, 200, "the refresh doesn't shrink the list");
  const ids = section(WXPN).videos.map((v) => Number(v.id));
  assert.deepEqual(
    ids,
    Array.from({ length: 200 }, (_, i) => i + 1),
    "every video, in order, none missing",
  );
  assert.equal(section(WXPN).more, false);
});

test("switched off by the station, the collections aren't read at all", async () => {
  const { applySwitches } = await import("../features.js");
  const real = globalThis.fetch;
  let asked = 0;
  globalThis.fetch = (...args) => {
    asked++;
    return real(...args);
  };
  try {
    applySwitches(["videos"]);
    assert.equal(loadVideos({ force: true }), null);
    assert.equal(asked, 0, "no request to Brightcove");
  } finally {
    applySwitches([]);
    globalThis.fetch = real;
  }
});

test("after videos are taken out upstream, a refresh reads on so no video is skipped", async () => {
  // The listener has loaded videos 1–192.
  await opened(WORLD_CAFE, page(1, 200));
  await loadMoreVideos(WORLD_CAFE);
  assert.equal(section(WORLD_CAFE).videos.length, 192);
  // Then the first two are taken out of the collection: everything moves up.
  lists[WORLD_CAFE] = page(3, 198);
  await loadVideos({ force: true });
  await loadMoreVideos(WORLD_CAFE);
  assert.deepEqual(
    section(WORLD_CAFE).videos.map((v) => Number(v.id)),
    Array.from({ length: 198 }, (_, i) => i + 3),
    "3 to 200 in order: 193 and 194 not skipped, and 1 and 2 gone",
  );
});
