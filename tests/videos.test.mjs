import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detailWithin,
  matchVideos,
  normalizeVideo,
  oneFeed,
  parsePlaylist,
  playerUrl,
  splitTitle,
  videoRows,
} from "../videos.js";
import { parseVideoSections } from "../config.js";

test("video names read as an artist and what it is", () => {
  const cases = [
    [
      "Julia Jacklin on World Cafe | Studio Session & Interview",
      "",
      ["Julia Jacklin", "World Cafe · Studio Session & Interview"],
    ],
    ["The Beths - World Cafe 2025", "", ["The Beths", "World Cafe 2025"]],
    [
      "Phosphorescent - Impossible Housee (World Cafe version)",
      "",
      ["Phosphorescent", "Impossible Housee (World Cafe version)"],
    ],
    [
      "Old 97's - Old 97's - World Cafe - At Home Performance & Interview",
      "",
      ["Old 97's", "World Cafe - At Home Performance & Interview"],
    ],
    [
      'Hudson Freeman - Hudson Freeman performs "If You Know Me" at XPN Studios',
      "",
      ["Hudson Freeman", 'Hudson Freeman performs "If You Know Me" at XPN Studios'],
    ],
    [
      "Iron & Wine - World Cafe: Backtracking | Live Session & Interview",
      "Iron & Wine",
      ["Iron & Wine", "World Cafe: Backtracking · Live Session & Interview"],
    ],
    ['WXPN - "NOU LA - Part 1"', "", ["", "NOU LA - Part 1"]],
    ["35 Years of World Cafe", "", ["", "35 Years of World Cafe"]],
  ];
  for (const [name, performer, [artist, detail]] of cases) {
    assert.deepEqual(splitTitle(name, performer), { artist, detail }, name);
  }
});

test("in its show's row, a video's line leaves the show's name out and the rest in", () => {
  const cases = {
    "World Cafe · Studio Session & Interview": "Studio Session & Interview",
    "Nine Pins (World Cafe Version)": "Nine Pins",
    "Swim and Sleep (Like a Shark) - (WXPN - World Cafe Version)": "Swim and Sleep (Like a Shark)",
    "Full Set (Recorded Live for The Key Studio Sessions)": "Full Set",
    "Arriba Pichataro (Live on Indie Rock Hit Parade)": "Arriba Pichataro",
    // What says more than whose it is stays, and so does a name with nothing else.
    "4 Song Set (World Cafe At Home Session)": "4 Song Set (World Cafe At Home Session)",
    "Mercy (Live at World Cafe Live)": "Mercy (Live at World Cafe Live)",
    "World Cafe (Sense of Place: Japan)": "World Cafe (Sense of Place: Japan)",
    "Free at Noon (Full Set)": "Free at Noon (Full Set)",
    "Still Around": "Still Around",
  };
  for (const [detail, line] of Object.entries(cases)) {
    assert.equal(detailWithin(detail, "World Cafe"), line);
  }
});

test("a playlist becomes videos, each once, in its order", () => {
  const raw = (id, name, extra = {}) => ({
    id,
    name,
    duration: 2196000,
    poster: `https://cf-images.us-east-1.prod.boltdns.net/v1/static/1/${id}/1280x720/match/image.jpg`,
    published_at: "2026-10-01T21:31:00.000Z",
    tags: ["worldcafe", " NPRFeatured "],
    custom_fields: { artist_performer: "The Wiggles" },
    long_description: "  The Wiggles   visit World Cafe. ",
    ...extra,
  });
  const videos = parsePlaylist({
    videos: [
      raw("6406083303112", "The Wiggles on World Cafe | Studio Session & Interview"),
      raw("6406083303112", "The Wiggles on World Cafe | Studio Session & Interview"),
      raw("x", "Bad id"),
      raw("6405549360112", ""),
      raw("6405549360113", "No poster", { poster: "http://insecure/x.jpg", thumbnail: null }),
    ],
  });
  assert.deepEqual(
    videos.map((v) => v.id),
    ["6406083303112", "6405549360113"],
  );
  const [wiggles, noPoster] = videos;
  assert.equal(wiggles.artist, "The Wiggles");
  assert.equal(wiggles.detail, "World Cafe · Studio Session & Interview");
  assert.equal(wiggles.duration, 2196);
  assert.equal(wiggles.description, "The Wiggles visit World Cafe.");
  assert.deepEqual(wiggles.tags, ["worldcafe", "nprfeatured"]);
  assert.equal(wiggles.published, "2026-10-01T21:31:00.000Z");
  assert.equal(noPoster.poster, "", "only https images");
  assert.equal(normalizeVideo(null), null);
  assert.deepEqual(parsePlaylist({ error: "nope" }), []);
});

test("videos play in the account's player, counted as the app", () => {
  const url = new URL(playerUrl("6406083303112", { account: "123", player: "default" }));
  assert.equal(
    url.origin + url.pathname,
    "https://players.brightcove.net/123/default_default/index.html",
  );
  assert.equal(url.searchParams.get("videoId"), "6406083303112");
  assert.equal(url.searchParams.get("autoplay"), "play");
  assert.equal(url.searchParams.get("playsinline"), "true");
  assert.equal(url.searchParams.get("applicationId"), "wxpn-app");
});

test("searching finds artists, titles, descriptions and tags", () => {
  const videos = parsePlaylist({
    videos: [
      { id: "1", name: "Mitski on World Cafe | Live Session", tags: ["worldcafe"] },
      { id: "2", name: "Sotomayor - World Cafe Mini Concert", long_description: "Cumbia." },
      { id: "3", name: "Hudson Freeman - Live at XPN Studios", tags: ["homegrown"] },
    ],
  });
  assert.deepEqual(
    matchVideos(videos, "mitski").map((v) => v.id),
    ["1"],
  );
  assert.deepEqual(
    matchVideos(videos, "cumbia").map((v) => v.id),
    ["2"],
  );
  assert.deepEqual(
    matchVideos(videos, "HOMEGROWN").map((v) => v.id),
    ["3"],
  );
  assert.equal(matchVideos(videos, "  ").length, 3);
});

test("video sections: the station's own by default, a list, or off", () => {
  assert.deepEqual(parseVideoSections(undefined), [
    { label: "World Cafe", playlist: "1876180529963365406" },
    { label: "WXPN", playlist: "1874727417810648125" },
    { label: "Indie Rock Hit Parade", playlist: "1876181062829765722" },
  ]);
  assert.deepEqual(parseVideoSections("Sessions=123, Home Grown=456, broken=abc"), [
    { label: "Sessions", playlist: "123" },
    { label: "Home Grown", playlist: "456" },
  ]);
  assert.deepEqual(parseVideoSections("off"), []);
});

test("a video from the station's old service goes by its number there, not its date", () => {
  const raw = (id, more) => ({ id, name: `Artist ${id} - Song`, ...more });
  const moved = (id, number) =>
    raw(id, {
      published_at: `2026-09-09T05:03:0${id}Z`,
      custom_fields: { vuhaus_video_id: number },
    });
  const videos = parsePlaylist({
    videos: [moved("1", "12000"), moved("2", "9500"), raw("3", { created_at: "2026-10-05" })],
  });
  assert.deepEqual(
    videos.map((v) => v.published),
    [null, null, "2026-10-05T00:00:00.000Z"],
    "the day it was moved is no date to show",
  );
  assert.deepEqual(
    oneFeed([{ videos, status: "live" }]).videos.map((v) => v.id),
    ["3", "1", "2"],
  );
});

test("a file's name reads as a video's", () => {
  const { artist, detail } = normalizeVideo({ id: "1", name: "WC-2026-OldKites-StillUp-rev03" });
  assert.deepEqual([artist, detail], ["Old Kites", "Still Up"]);
});

test("each video is in one row: the section its name or its words speak of", () => {
  const raw = (id, name, more = {}) => ({ id: String(id), name, duration: 200000, ...more });
  const videos = parsePlaylist({
    videos: [
      raw(1, "Low on World Cafe | Studio Session & Interview", { duration: 2700000 }),
      raw(2, "Low - Days (Recorded Live for World Cafe)"),
      raw(3, "Low - Days", { tags: ["worldcafe"] }),
      raw(4, "Low - World Cafe (Sense of Place: Japan)", { duration: 1400000 }),
      raw(5, "Low - Days", { long_description: "Live at World Cafe Live in Philadelphia." }),
      raw(6, "Low - Free At Noon Concert", { long_description: "For The Key Studio Sessions." }),
      raw(7, "Low - Days (Live at NON COMM 2025)"),
      raw(8, "Low - Full Set", { long_description: "At the 2024 XPoNential Music Festival." }),
      raw(9, "Low - WXPN Homegrown Live"),
      raw(10, "Low - Days", { long_description: "Live on the Indie Rock Hit Parade." }),
    ],
  });
  const rows = videoRows([{ videos, status: "live" }]);
  assert.deepEqual(
    rows.map((row) => [row.label, row.videos.map((v) => v.id).join(" ")]),
    [
      ["World Cafe sessions", "1"],
      ["World Cafe highlights", "2 3"],
      ["Indie Rock Hit Parade", "10"],
      ["Homegrown", "9"],
      ["Free at Noon", "6"],
      ["XPoNential Music Festival", "8"],
      ["NON-COMM", "7"],
      ["Sense of Place", "4"],
      ["More from WXPN", "5"],
    ],
  );
});

test("the collections are one feed: newest first, each video once", () => {
  const v = (id, published) => ({ id, published });
  const feed = oneFeed([
    { videos: [v("1", "2026-10-01"), v("2", "2026-09-01")], status: "live", more: false },
    { videos: [v("3", "2026-10-05"), v("1", "2026-10-01")], status: "cache", more: true },
  ]);
  assert.deepEqual(
    feed.videos.map((x) => x.id),
    ["3", "1", "2"],
  );
  assert.equal(feed.status, "cache", "one collection couldn't be refreshed");
  assert.equal(feed.more, true);
  const empty = (status) => ({ videos: [], status, more: false });
  assert.equal(oneFeed([empty("error"), empty("loading")]).status, "loading");
  assert.equal(oneFeed([empty("error"), empty("error")]).status, "error");
  const live = { videos: [v("1", "2026-10-01")], status: "live", more: false };
  assert.equal(
    oneFeed([live, empty("error")]).status,
    "cache",
    "a collection that failed beside one that loaded still says so",
  );
  assert.equal(oneFeed([live, { ...live, videos: [v("2", "")] }]).status, "live");
});
