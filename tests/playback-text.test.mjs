import { test } from "node:test";
import assert from "node:assert/strict";
import { playbackText, statusLine } from "../playback-text.js";
import { STREAMS } from "../streams.js";

const station = STREAMS.xpn;

test("the play control always says what a tap will do", () => {
  assert.equal(playbackText({ status: "paused", playing: false, station }).button, "Listen live");
  assert.equal(playbackText({ status: "playing", playing: true, station }).label, "Pause WXPN");
  assert.equal(playbackText({ status: "loading", playing: false, station }).badge, "Connecting");
  assert.equal(playbackText({ status: "error", playing: false, station }).button, "Try again");
});

test("the status line speaks up only when something needs saying", () => {
  const ready = { status: "ready" };
  const unavailable = { status: "unavailable" };
  const { homegrown } = STREAMS;
  assert.equal(statusLine({ status: "paused", station }, ready), "");
  assert.equal(statusLine({ status: "playing", station }, ready), "");
  assert.match(statusLine({ status: "blocked", station }, ready), /Tap Listen live/);
  assert.match(
    statusLine({ status: "playing", station, playing: true }, unavailable),
    /music keeps playing/,
  );
  assert.match(
    statusLine({ status: "paused", station, playing: false }, unavailable),
    /can still listen live/,
  );
  assert.equal(statusLine({ status: "playing", station: homegrown }, unavailable), "");
  assert.doesNotMatch(statusLine({ status: "blocked", station }, ready), /browser/i);
  // Which station it is, since the others may be fine.
  assert.match(
    statusLine({ status: "reconnecting", station: homegrown }, ready),
    /trouble reaching Homegrown/,
  );
  assert.match(
    statusLine({ status: "error", station: homegrown }, ready),
    /^Homegrown can’t be reached right now/,
  );
});
