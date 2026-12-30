// Video pages (videos.js): whether there's another page, and where it
// starts, go by what the server sent, not by what was left to show.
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

const { fillRow, getVideos, loadEveryVideo, loadMoreVideos, loadVideos, videoRows } =
  await import("../videos.js");
const section = (playlist) => getVideos().sections.find((s) => s.playlist === playlist);
// A collection opened for the first time.
const opened = async (playlist, videos) => {
  lists[playlist] = [];
  await loadVideos({ force: true });
  lists[playlist] = videos;
  await loadVideos({ force: true });
};

test("a full page with a duplicate still leads to the next page, from the right place", async () => {
  lists[WORLD_CAFE] = page(1, 51);
  lists[WORLD_CAFE][47] = video(47); // the server repeats one: 47 to show, 48 sent
  await loadVideos({ force: true });
  assert.equal(section(WORLD_CAFE).videos.length, 47);
  assert.equal(section(WORLD_CAFE).more, true, "48 came back, so there may be more");
  await loadMoreVideos(WORLD_CAFE);
  assert.equal(section(WORLD_CAFE).videos.at(-1).id, "51", "the next page starts at 48");
  assert.equal(section(WORLD_CAFE).videos.length, 50);
  assert.equal(section(WORLD_CAFE).more, false);
});

test("a page and a refresh take turns: neither undoes the other", async () => {
  // 192 videos open: two full pages.
  await opened(WORLD_CAFE, page(1, 338));
  await loadMoreVideos(WORLD_CAFE);
  assert.equal(section(WORLD_CAFE).videos.length, 192);

  // The list's third page is slow to answer.
  let release;
  waits[`${WORLD_CAFE}@192`] = new Promise((resolve) => (release = resolve));
  const more = loadMoreVideos(WORLD_CAFE);
  await new Promise(setImmediate); // it is on its way

  // Meanwhile a refresh is asked for; it waits for the page. By its turn there
  // is a new video.
  // (The held page already has its answer; the refresh will read these.)
  const refresh = loadVideos({ force: true });
  lists[WORLD_CAFE].unshift(video(5000));
  delete waits[`${WORLD_CAFE}@192`];
  release();
  await more;
  assert.equal(section(WORLD_CAFE).videos.length, 336, "the page landed");
  await refresh;
  const ids = section(WORLD_CAFE).videos.map((v) => v.id);
  assert.equal(ids.length, 336, "the refresh read as far as the listener had gone");
  assert.ok(ids.includes("5000"), "the new video is in the list");
  assert.equal(section(WORLD_CAFE).offset, 336);
  assert.equal(section(WORLD_CAFE).more, true, "336 and on are still to come");
  await loadMoreVideos(WORLD_CAFE);
  assert.equal(section(WORLD_CAFE).videos.at(-1).id, "338", "nothing skipped");

  // With nothing new at the top, a refresh leaves the other pages be.
  lists[WORLD_CAFE].splice(100, 1);
  await loadVideos({ force: true });
  assert.equal(section(WORLD_CAFE).videos.length, 339);
  assert.equal(section(WORLD_CAFE).more, false);
});

test("a row reads on until it has enough, and stops where a page fails", async () => {
  // Four Free at Noon concerts, far down the long list.
  lists[WORLD_CAFE] = [];
  lists[WXPN] = page(1, 400);
  for (const at of [200, 210, 340, 350]) lists[WXPN][at].name = `Low ${at} - Free at Noon`;
  await loadVideos({ force: true });
  const row = () =>
    videoRows(getVideos().sections).find((r) => r.label === "Free at Noon").videos.length;
  await fillRow("Free at Noon", 2);
  assert.equal(row(), 2);
  assert.equal(section(WXPN).offset, 336, "and no further");
  failing.add(336);
  await fillRow("Free at Noon", 4);
  assert.equal(section(WXPN).moreFailed, true);
  assert.equal(row(), 2);
  failing.clear();
  let reads = 0;
  const real = globalThis.fetch;
  globalThis.fetch = (url) => {
    reads++;
    return real(url);
  };
  await Promise.all([fillRow("Free at Noon", 4), fillRow("Homegrown", 1)]);
  assert.equal(row(), 4);
  assert.equal(reads, 1, "rows that ask at once share a page");
  await fillRow("Free at Noon", 9);
  assert.equal(reads, 1, "nothing left to read");
  globalThis.fetch = real;
});

test("a search has every list read to its end", async () => {
  await opened(WORLD_CAFE, page(1, 60));
  await opened(WXPN, page(100, 400));
  await loadEveryVideo();
  assert.equal(section(WORLD_CAFE).videos.length, 60);
  assert.equal(section(WXPN).videos.length, 400);
});
