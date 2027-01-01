// The phone apps' second copy of what a listener saved (kept-storage.js): put back
// when the web view's localStorage was cleared, and never replaced by the
// empty defaults when it couldn't be read. The phone's storage is a stand-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { restoreKept } from "../kept-storage.js";
import { fakeWindow } from "./fake-window.mjs";

const ALARM = "xpn.alarm.v1";
const FAVORITES = "xpn.favorites.v1";

test("what localStorage lost is put back; what it still has stays", async () => {
  const memory = fakeWindow({ storage: [[ALARM, '{"time":"08:00"}']] });
  const copies = { [ALARM]: '{"time":"07:00"}', [FAVORITES]: '{"songs":{}}' };
  const api = { get: async ({ key }) => ({ value: copies[key] ?? null }) };
  assert.equal(await restoreKept({ api, storage: globalThis.window.localStorage }), true);
  assert.equal(memory.get(FAVORITES), '{"songs":{}}');
  assert.equal(memory.get(ALARM), '{"time":"08:00"}');
});

test("a phone whose storage fails or never answers still starts the app", async () => {
  const memory = fakeWindow();
  const storage = globalThis.window.localStorage;
  const fails = { get: async () => Promise.reject(new Error("no")) };
  const hangs = { get: () => new Promise(() => {}) };
  assert.equal(await restoreKept({ api: fails, storage }), false);
  assert.equal(await restoreKept({ api: hangs, storage, timeout: 5 }), false);
  assert.deepEqual(
    [...memory.keys()],
    ["xpn.kept.unrestored"],
    "nothing saved but a note to look again",
  );
});

test("favorites saved while the copy couldn't be read are added to it at the next launch", async () => {
  const memory = fakeWindow();
  const storage = globalThis.window.localStorage;
  const copy = { [FAVORITES]: '{"songs":{"a--b":{"id":"a--b"}},"shows":{}}' };
  const fails = { get: async () => Promise.reject(new Error("no")) };
  assert.equal(await restoreKept({ api: fails, storage }), false);
  // A song saved in that session: localStorage now holds only it.
  memory.set(FAVORITES, '{"songs":{"c--d":{"id":"c--d"}},"shows":{}}');
  const api = { get: async ({ key }) => ({ value: copy[key] ?? null }) };
  assert.equal(await restoreKept({ api, storage }), true);
  assert.deepEqual(Object.keys(JSON.parse(memory.get(FAVORITES)).songs).sort(), ["a--b", "c--d"]);
  assert.equal(memory.has("xpn.kept.unrestored"), false);
  // Later launches go back to keeping what localStorage has.
  memory.set(FAVORITES, '{"songs":{},"shows":{}}');
  await restoreKept({ api, storage });
  assert.equal(memory.get(FAVORITES), '{"songs":{},"shows":{}}');
});
