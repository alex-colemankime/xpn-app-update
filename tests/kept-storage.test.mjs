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
  assert.equal(memory.size, 0);
});
