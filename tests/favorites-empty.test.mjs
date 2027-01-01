// A device with nothing saved gets nothing written at launch, so the phone's
// copy of Favorites (kept-storage.js) can still be put back next time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeWindow } from "./fake-window.mjs";

const memory = fakeWindow();
const { getSavedSongs } = await import("../favorites.js");

test("loading Favorites with nothing stored writes nothing", () => {
  assert.deepEqual(getSavedSongs(), []);
  assert.equal(memory.has("xpn.favorites.v1"), false);
});
