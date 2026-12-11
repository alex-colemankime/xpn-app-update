// The home screen widget (widget.js): what it shows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { widgetColors, widgetNowPlaying } from "../widget.js";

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
    },
  );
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
  const tint = { light: "#2a5d8f", dark: "#8fb8e0", wash: { light: "#e9eef4", dark: "#141a20" } };
  assert.deepEqual(widgetColors(tint), {
    washLight: "#e9eef4",
    washDark: "#141a20",
    accentLight: "#2a5d8f",
    accentDark: "#8fb8e0",
  });
  // Grey art has hearts but no wash; no art, nothing.
  assert.deepEqual(widgetColors({ light: "#555555", dark: "#aaaaaa" }), {
    washLight: "",
    washDark: "",
    accentLight: "#555555",
    accentDark: "#aaaaaa",
  });
  assert.deepEqual(widgetColors(null), {
    washLight: "",
    washDark: "",
    accentLight: "",
    accentDark: "",
  });
});
