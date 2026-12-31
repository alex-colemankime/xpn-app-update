// CarPlay and Android Auto (car.js): the car's commands, and what it shows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { carCommand, carLines, carNowPlaying, carScreens } from "../car.js";
import { SHOWS } from "../catalog.js";
import { songId } from "../favorites.js";

function actions(episodeState = null) {
  const done = [];
  return {
    done,
    live: {
      select: (id) => done.push(`select ${id}`),
      play: () => done.push("play"),
      pause: () => done.push("pause"),
      step: (n) => done.push(`step ${n}`),
    },
    library: {
      heart: (id) => done.push(`heart ${id}`),
      follow: (id) => done.push(`follow ${id}`),
      playEpisode: (id) => done.push(`play episode ${id}`),
      load: () => done.push("load"),
      connected: (on) => done.push(`connected ${on}`),
    },
    episode: {
      skip: (s) => done.push(`skip ${s}`),
      current: () => episodeState,
      play: () => done.push("episode play"),
      pause: () => done.push("episode pause"),
    },
  };
}

test("choosing a station in the car plays it; play and pause work as the app's", () => {
  const a = actions();
  carCommand({ action: "play", stationId: "xpn2" }, a);
  carCommand({ action: "pause" }, a);
  carCommand({ action: "play" }, a);
  assert.deepEqual(a.done, ["select xpn2", "play", "pause", "play"]);
});

test("with an archive episode in the bar, play and pause are the episode's", () => {
  const a = actions({ episode: { id: "e1", title: "Show" }, status: "playing" });
  carCommand({ action: "pause" }, a);
  carCommand({ action: "play" }, a);
  carCommand({ action: "play", stationId: "xpn" }, a);
  assert.deepEqual(a.done, ["episode pause", "episode play", "select xpn", "play"]);
});

test("an unknown station or command does nothing", () => {
  const a = actions();
  carCommand({ action: "play", stationId: "nope" }, a);
  carCommand({ action: "skip" }, a);
  carCommand(null, a);
  assert.deepEqual(a.done, []);
});

test("the car shows the episode while it plays, with no station marked", () => {
  const shown = carNowPlaying(
    { streamId: "xpn", playing: false, track: null },
    {
      episode: { title: "Waxahatchee", showName: "World Cafe", image: "https://x/a.jpg" },
      status: "playing",
    },
  );
  assert.deepEqual(shown, {
    stationId: "",
    playing: true,
    title: "Waxahatchee",
    artist: "World Cafe",
    album: "WXPN archive",
    artwork: "https://x/a.jpg",
  });
});

test("the car shows the song when one is known, else the station", () => {
  assert.deepEqual(
    carNowPlaying({
      streamId: "xpn",
      playing: true,
      track: { title: "Hello", artist: "Waxahatchee", img: "https://i.scdn.co/a.jpg" },
    }),
    {
      stationId: "xpn",
      playing: true,
      title: "Hello",
      artist: "Waxahatchee",
      album: "WXPN",
      artwork: "https://i.scdn.co/a.jpg",
    },
  );
  // A picture of the app's own is its path in the build.
  const session = { title: "Hello", artist: "Waxahatchee", img: "/shows/indie.jpg" };
  assert.equal(carNowPlaying({ streamId: "xpn", track: session }).artwork, "shows/indie.jpg");
  const quiet = carNowPlaying({ streamId: "homegrown", playing: false, track: null });
  assert.equal(quiet.title, "Homegrown");
  assert.equal(quiet.playing, false);
});

test("the widget's toggle plays what was stopped and pauses what was playing", () => {
  const stopped = actions();
  stopped.live.getSnapshot = () => ({ playing: false, status: "paused" });
  carCommand({ action: "toggle" }, stopped);
  const on = actions();
  on.live.getSnapshot = () => ({ playing: false, status: "loading" });
  carCommand({ action: "toggle" }, on);
  const episode = actions({ episode: { id: "e1" }, status: "paused" });
  carCommand({ action: "toggle" }, episode);
  assert.deepEqual([stopped.done, on.done, episode.done], [["play"], ["pause"], ["episode play"]]);
});

test("the car's keys and lists do what the app's do", () => {
  const live = actions();
  const events = [
    { action: "next" },
    { action: "previous" },
    { action: "heart" },
    { action: "heart", id: "a--b" },
    { action: "follow", id: "worldcafe" },
    { action: "episode", id: "e1" },
    { action: "browse" },
    { action: "connected" },
    { action: "disconnected" },
  ];
  for (const event of events) carCommand(event, live);
  assert.deepEqual(live.done, [
    "step 1",
    "step -1",
    "heart ",
    "heart a--b",
    "follow worldcafe",
    "play episode e1",
    "load",
    "connected true",
    "load",
    "connected false",
  ]);
  const past = actions({ episode: { id: "e1" }, status: "playing" });
  carCommand({ action: "next" }, past);
  carCommand({ action: "previous" }, past);
  assert.deepEqual(past.done, ["skip 30", "skip -15"], "an episode moves on and back");
});

const cafe = { show: SHOWS.worldcafe, endsAt: Date.parse("2026-10-20T20:00:00Z") };
const xpn = { id: "xpn", label: "WXPN", tagline: "88.5 FM · Public Radio" };

test("under a song are its artist and album, then the show and the station", () => {
  const song = {
    title: "Motion Sickness",
    artist: "Phoebe Bridgers",
    album: "Stranger in the Alps",
  };
  assert.deepEqual(carLines(song, xpn, cafe), {
    artist: "Phoebe Bridgers · Stranger in the Alps",
    album: "World Cafe on WXPN",
  });
  // An album named for its artist or song says nothing new; XPN2 has no schedule.
  assert.deepEqual(
    carLines({ ...song, album: song.title }, { ...xpn, id: "xpn2", label: "XPN2" }, cafe),
    {
      artist: "Phoebe Bridgers",
      album: "XPN2",
    },
  );
  assert.deepEqual(carLines(null, xpn, null), { artist: xpn.tagline, album: "" });
});

const at = (time) => ({ date: "2026-10-20", time, at: Date.parse(`2026-10-20T${time}:00-04:00`) });
const now = { title: "Motion Sickness", artist: "Phoebe Bridgers", img: "", ...at("14:59") };
const before = [
  { title: "Billy Came Back", artist: "This is Lorelei", img: "https://x/a.jpg", ...at("14:56") },
  { title: "Cut Your Hair", artist: "Pavement", img: "/shows/indie.jpg", ...at("14:44") },
];
const archive = [
  { id: "e2", show: "worldcafe", title: "Monday, October 19", feature: "Friko", image: "" },
  { id: "e1", show: "funky", title: "Friday, October 16", feature: "", image: "" },
];

test("the car lists the songs before this one, each with its heart, and past shows", () => {
  const saved = new Set([songId(before[0]), "worldcafe"]);
  const screens = carScreens({
    songs: { streamId: "xpn", tracks: [now, ...before, before[0]], live: now },
    onAir: cafe,
    episodes: archive,
    isSaved: (type, item) => saved.has(type === "songs" ? songId(item) : item.id),
  });
  assert.match(screens.onAir, /^World Cafe · until /);
  assert.deepEqual([screens.canSave, screens.saved], [true, false]);
  assert.equal(screens.recentTitle, "Recently played on WXPN");
  assert.deepEqual(
    screens.recent.map((r) => [r.title, r.artwork, r.saved]),
    [
      ["Billy Came Back", "https://x/a.jpg", true],
      ["Cut Your Hair", "shows/indie.jpg", false],
    ],
    "once each, though one played twice",
  );
  assert.match(screens.recent[0].detail, /^This is Lorelei · \d/);
  assert.deepEqual(screens.show, {
    id: "worldcafe",
    name: "World Cafe",
    artwork: "shows/worldcafe.jpg",
    followed: true,
  });
  assert.deepEqual(
    screens.showEpisodes.map((e) => e.id),
    ["e2"],
  );
  assert.deepEqual(
    screens.episodes.map((e) => [e.id, e.title]),
    [
      ["e2", "World Cafe"],
      ["e1", SHOWS.funky.name],
    ],
  );
});

test("a station with no songs has no list and nothing to save; an episode can be saved", () => {
  const quiet = { streamId: "homegrown", tracks: [], live: null };
  const screens = carScreens({ songs: quiet, onAir: cafe });
  assert.deepEqual(
    [screens.recent, screens.recentTitle, screens.canSave, screens.show],
    [[], "", false, null],
  );
  // WXPN's row in the list still says what is on there.
  assert.match(screens.onAir, /^World Cafe/);
  const past = carScreens({
    songs: quiet,
    episode: { episode: archive[0], status: "playing" },
    isSaved: (type, item) => type === "episodes" && item.id === "e2",
  });
  assert.deepEqual([past.canSave, past.saved], [true, true]);
});
