// What happens to Favorites when the device's storage is full (storage.js,
// favorites.js): nothing looks saved that would be gone at the next launch, and
// stories leave room for everything else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeWindow } from "./fake-window.mjs";

// A browser's storage, with its limit.
const LIMIT = 300000;
const memory = fakeWindow();
globalThis.window.localStorage.setItem = (key, value) => {
  const others = [...memory].reduce((n, [k, v]) => (k === key ? n : n + v.length), 0);
  if (others + value.length > LIMIT) throw new Error("QuotaExceededError");
  memory.set(key, value);
};
const { getFavorite, restoreFavorite, toggleFavorite } = await import("../favorites.js");
const { getToast, showToast } = await import("../toast.js");
const stored = () => JSON.parse(memory.get("xpn.favorites.v1"));
const story = (id) => ({ id, title: `Story ${id}`, words: "w".repeat(20000) });
const song = (title) => ({ title, artist: "Ada & the Tides" });

test("a story is saved while there is room left over for the rest", () => {
  assert.equal(toggleFavorite("stories", story("1")), true);
  assert.equal(toggleFavorite("stories", story("2")), true);
  assert.equal(toggleFavorite("stories", story("3")), false, "too little would be left");
  assert.equal(getFavorite("stories", { id: "3" }), null);
  assert.match(getToast().text, /Favorites is full/);
  assert.deepEqual(Object.keys(stored().stories), ["1", "2"]);
  assert.equal(memory.has("xpn.spare"), false, "the spare room is let go");
  assert.equal(toggleFavorite("songs", song("Low Water")), true, "and a song uses it");
  assert.equal(Object.keys(stored().songs).length, 1);
});

test("with no room at all, a song isn't shown as saved, and removing makes room", () => {
  const used = [...memory.values()].reduce((n, v) => n + v.length, 0);
  memory.set("other", "x".repeat(LIMIT - used));
  showToast("");
  assert.equal(toggleFavorite("songs", song("High Tide")), false);
  assert.equal(getFavorite("songs", song("High Tide")), null);
  assert.match(getToast().text, /Favorites is full/);
  const removed = getFavorite("stories", { id: "1" });
  assert.equal(toggleFavorite("stories", { id: "1" }), true);
  assert.equal(toggleFavorite("songs", song("High Tide")), true);
  assert.deepEqual(Object.keys(stored().stories), ["2"]);
  // Undo, once its room is taken, says so too.
  memory.set("other", memory.get("other") + "x".repeat(20000));
  restoreFavorite("stories", removed);
  assert.equal(getFavorite("stories", { id: "1" }), null);
});
