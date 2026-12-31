import { test } from "node:test";
import assert from "node:assert/strict";
import { castKind, followOutput, promptCast, thisDevice } from "../cast.js";

const airplay = { webkitShowPlaybackTargetPicker: () => "airplay picker" };
const chrome = { remote: { prompt: async () => "cast picker" } };

test("Apple devices get AirPlay, Chrome gets Cast, others nothing", () => {
  assert.equal(castKind(airplay), "airplay");
  assert.equal(castKind(chrome), "cast");
  // Safari has both; its picker is AirPlay.
  assert.equal(castKind({ ...airplay, ...chrome }), "airplay");
  assert.equal(castKind({}), null);
  assert.equal(castKind(null), null);
});

test("the picker opens for the element it's given", async () => {
  assert.equal(await promptCast(airplay), "airplay picker");
  assert.equal(await promptCast(chrome), "cast picker");
  await assert.rejects(promptCast({}));
});

test("a device is named as its owner would, an iPad too, which says it is a Mac", () => {
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
  assert.equal(
    thisDevice({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)" }),
    "This iPhone",
  );
  assert.equal(thisDevice({ userAgent: mac, maxTouchPoints: 5 }), "This iPad");
  assert.equal(thisDevice({ userAgent: mac, maxTouchPoints: 0 }), "This computer");
  assert.equal(thisDevice({ userAgent: "Mozilla/5.0 (Linux; Android 16)" }), "This phone");
});

test("an element is followed to another device and back, and one that can't go is left alone", () => {
  const heard = {};
  const audio = { ...airplay, addEventListener: (name, listener) => (heard[name] = listener) };
  assert.equal(followOutput(audio), audio);
  assert.deepEqual(Object.keys(heard), ["webkitcurrentplaybacktargetiswirelesschanged"]);
  assert.deepEqual(followOutput({}), {});
});
