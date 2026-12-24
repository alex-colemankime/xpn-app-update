// The home screen widget (widget.js): what it shows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { songToSave, widgetColors, widgetNowPlaying } from "../widget.js";

test("the widget names the stream, the song and the show on the air", () => {
  const track = { title: "Motion Sickness", artist: "Phoebe Bridgers", img: "https://a/b.jpg" };
  assert.deepEqual(
    widgetNowPlaying({ streamId: "xpn", playing: true, track }, null, "World Cafe"),
    {
      stationId: "xpn",
      station: "WXPN",
      title: "Motion Sickness",
      artist: "Phoebe Bridgers",
      show: "World Cafe",
      artwork: "https://a/b.jpg",
      playing: true,
      canSave: true,
      saved: false,
    },
  );
});

test("the show follows WXPN's logo, so it doesn't say WXPN again", () => {
  const show = (name) => widgetNowPlaying({ streamId: "xpn", track: null }, null, name).show;
  assert.equal(show("WXPN Morning Show"), "Morning Show");
  assert.equal(show("The New Music Show on XPN"), "The New Music Show on XPN");
  assert.equal(show(""), "");
});

test("without a song it shows the stream; only WXPN has a show on the air", () => {
  const w = widgetNowPlaying({ streamId: "xpn2", playing: false, track: null }, null, "World Cafe");
  assert.equal(w.station, "XPN2");
  assert.equal(w.title, "XPN2");
  assert.equal(w.artist, "XPoNential Radio");
  assert.equal(w.show, "");
  assert.equal(w.artwork, "");
});

test("an archived episode in the player bar is shown as the episode", () => {
  const w = widgetNowPlaying(
    { streamId: "xpn", playing: false, track: null },
    {
      episode: { title: "Sunday, October 18", showName: "Sleepy Hollow", image: "i.jpg" },
      status: "loading",
    },
    "World Cafe",
  );
  assert.equal(w.station, "Sleepy Hollow");
  assert.equal(w.stationId, "");
  assert.equal(w.title, "Sunday, October 18");
  assert.equal(w.playing, true);
  assert.equal(w.show, "");
  assert.equal(w.artwork, "", "the app's own show art isn't reachable from native code");
});

test("the widget takes the song's colors from its artwork, or keeps its own", () => {
  const wash = { light: "#e9eef4", dark: "#141a20" };
  const tint = { light: "#2a5d8f", dark: "#8fb8e0", wash, veil: 0.5 };
  assert.deepEqual(widgetColors(tint), { washLight: "#e9eef4", washDark: "#141a20", veil: 0.5 });
  // Grey art gives no wash; no art, nothing.
  assert.deepEqual(widgetColors({ light: "#555555", dark: "#aaaaaa", veil: 0.42 }), {
    washLight: "",
    washDark: "",
    veil: 0.42,
  });
  assert.deepEqual(widgetColors(null), { washLight: "", washDark: "", veil: 0.73 });
});

test("the widget's heart: shown filled once saved, never for a station or an episode", () => {
  const track = { title: "Motion Sickness", artist: "Phoebe Bridgers" };
  const saved = (t) => t.title === "Motion Sickness";
  assert.equal(widgetNowPlaying({ streamId: "xpn", track }, null, "", saved).saved, true);
  const bare = widgetNowPlaying({ streamId: "xpn", track: null }, null, "", saved);
  assert.deepEqual([bare.canSave, bare.saved], [false, false]);
  const ep = { episode: { title: "Sunday", showName: "Sleepy Hollow" }, status: "playing" };
  assert.equal(widgetNowPlaying({ streamId: "xpn", track }, ep, "", saved).canSave, false);
});

test("a heart from the widget saves the song it showed, whole when it's still on", () => {
  const live = {
    title: "Motion Sickness",
    artist: "Phoebe Bridgers",
    album: "Stranger in the Alps",
  };
  const tap = { title: "Motion Sickness", artist: "Phoebe Bridgers", img: "a.jpg" };
  assert.equal(songToSave(tap, live), live);
  const next = { title: "Kyoto", artist: "Phoebe Bridgers" };
  assert.deepEqual(songToSave(tap, next), tap, "the song shown, though another is on now");
  assert.equal(songToSave({}, live), null);
});
