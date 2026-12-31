// What the December 31 review found in the players, the alarm, favorites and
// the reporting switch, each kept from coming back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeWindow } from "./fake-window.mjs";

fakeWindow();
let audio;
globalThis.Audio = class extends EventTarget {
  constructor() {
    super();
    audio = this;
    this.starts = 0;
  }
  play() {
    this.starts++;
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  load() {}
  removeAttribute() {
    this.src = "";
  }
  getAttribute() {
    return this.src;
  }
};
const player = await import("../player.js");
const { createScheduler } = await import("../notifications.js");
const { createPhoneAlarm } = await import("../phone-alarm.js");
const { toggleFavorite, getSavedSongs } = await import("../favorites.js");
const { playbackText, statusLine } = await import("../playback-text.js");
const { episodeAt } = await import("../archive.js");

function start(t) {
  t.after(() => player.pauseStream());
  player.playStream();
  audio.dispatchEvent(new Event("playing"));
  audio.starts = 0;
}

test("a station command opens one connection while the radio is on", (t) => {
  start(t);
  player.playStation("xpn2");
  assert.equal(audio.starts, 1);
});

test("a repeated play command leaves a healthy connection alone", (t) => {
  start(t);
  player.playStation(player.getPlayerSnapshot().streamId);
  assert.equal(audio.starts, 0);
});

test("mute survives the next sleep timer tick", (t) => {
  start(t);
  let tick;
  t.mock.method(globalThis, "setInterval", (fn) => {
    tick = fn;
    return null;
  });
  player.setVolume(80);
  player.sleepUntil(Date.now() + 18000);
  tick();
  player.setVolume(0);
  tick();
  assert.equal(audio.volume, 0);
});

test("an existing weekly alarm cannot hide a dropped second alarm", async () => {
  const pending = [];
  let problem;
  const scheduler = createScheduler({
    api: {
      getPending: async () => ({ notifications: [...pending] }),
      schedule: async ({ notifications }) =>
        pending.push(...notifications.filter((n) => n.id !== 2)),
      cancel: async () => {},
    },
    now: () => 0,
    onTrouble: (value) => {
      problem = value;
    },
  });
  const plan = [1, 2].map((id) => ({
    id,
    at: id * 100000,
    on: { weekday: id, hour: 7, minute: 0 },
    body: "Wake",
  }));
  await scheduler.sync("radio-alarm", plan.slice(0, 1));
  await scheduler.sync("radio-alarm", plan);
  assert.equal(problem, true);
});

test("an unconfirmed alarm cancellation cannot report success", async () => {
  const alarm = createPhoneAlarm({
    kit: {
      status: async () => ({ permission: "granted" }),
      set: async () => {
        throw new Error("cancellation failed");
      },
    },
    notify: async () => "granted",
    onKind: () => {},
  });
  const outcome = await alarm.sync([]).catch(() => "failed");
  assert.notEqual(outcome, "granted");
});

test("a saved song from XPN2 retains its source", () => {
  toggleFavorite("songs", {
    title: "Example",
    artist: "Artist",
    streamId: "xpn2",
  });
  assert.equal(getSavedSongs()[0].streamId, "xpn2");
});

test("a saved WXPN play can still be matched to a broadcast", () => {
  const date = "2026-12-10T14:00:00Z";
  const track = {
    title: "Second example",
    artist: "Artist",
    streamId: "xpn",
    date: "2026-12-10",
    time: "09:01",
    at: Date.parse(date) + 60000,
  };
  const episodes = [{ date, aired: "2026-12-10", duration: 3600 }];
  assert.equal(episodeAt(episodes, track.at).from, 55);
  toggleFavorite("songs", track);
  const saved = getSavedSongs().find((s) => s.title === track.title);
  assert.equal(episodeAt(episodes, saved.at)?.from, 55);
});

test("an alarm the phone wouldn't let go of is reported, though the new one is set", async () => {
  const lingering = [];
  const answer = { set: [1002], left: [1004] };
  const alarm = createPhoneAlarm({
    kit: { status: async () => ({ permission: "granted" }), set: async () => answer },
    notify: async () => "granted",
    onLingering: (value) => lingering.push(value),
  });
  const on = { weekday: 2, hour: 7, minute: 0 };
  assert.equal(await alarm.sync([{ id: 1002, at: 1, on }]), "granted");
  answer.set = [];
  assert.equal(await alarm.sync([]), "unconfirmed", "turned off, but one is still there");
  answer.left = [];
  assert.equal(await alarm.sync([]), "granted");
  assert.deepEqual(lingering, [true, true, false]);
});

test("a song saved before stations were kept has none", () => {
  toggleFavorite("songs", { title: "Old one", artist: "Artist" });
  const saved = getSavedSongs().find((s) => s.title === "Old one");
  assert.equal("streamId" in saved || "at" in saved, false);
});

test("the player says music is playing only once it is, and why it isn't", () => {
  const station = { label: "WXPN", songFeed: {} };
  const unavailable = { status: "unavailable" };
  const line = (player) => statusLine({ station, ...player }, unavailable);
  assert.doesNotMatch(line({ status: "loading", playing: true }), /keeps playing/);
  assert.match(line({ status: "playing", playing: true }), /keeps playing/);
  assert.equal(playbackText({ status: "error", station }).badge, "WXPN unavailable");
  assert.equal(playbackText({ status: "blocked", station }).badge, "Tap to play");
});

test("switching reporting off lasts when there is no room to save the switch", async (t) => {
  const analytics = await import("../analytics.js");
  const storage = globalThis.window.localStorage;
  const realWrite = storage.setItem;
  t.mock.method(storage, "setItem", (key, value) => {
    if (key === "xpn.analytics") throw new Error("storage full");
    realWrite(key, value);
  });
  assert.equal(analytics.setReporting(false, { id: "G-TEST" }), true);
  const fresh = await import("../analytics.js?next-launch");
  assert.equal(fresh.reportingStore.getSnapshot().on, false);
  // With no room for anything, it says it won't last.
  storage.setItem.mock.mockImplementation(() => {
    throw new Error("storage full");
  });
  storage.removeItem("xpn.analytics.client");
  assert.equal(analytics.setReporting(false, { id: "G-TEST" }), false);
});
