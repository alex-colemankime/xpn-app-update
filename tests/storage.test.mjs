import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeWindow } from "./fake-window.mjs";
import { writeJson, createLocalStore } from "../storage.js";

test("blocked storage reports failure rather than telling the listener a save worked", () => {
  fakeWindow();
  Object.defineProperty(globalThis.window, "localStorage", {
    get() {
      throw new Error("storage blocked");
    },
    configurable: true,
  });
  assert.equal(writeJson("xpn.test", { a: 1 }), false);
  const store = createLocalStore("xpn.test", 0);
  assert.equal(
    store.keep(() => 1),
    false,
  );
  assert.equal(store.getSnapshot(), 0);
});

test("storage cleanup failures cannot mask an unsuccessful save", () => {
  fakeWindow({
    localStorage: {
      getItem: () => null,
      setItem(key) {
        if (key !== "xpn.spare") throw new Error("quota");
      },
      removeItem() {
        throw new Error("blocked");
      },
    },
  });
  assert.equal(writeJson("xpn.test", 1, 20), false);
});

test("unserializable values fail without corrupting storage", () => {
  const memory = fakeWindow({ storage: [["xpn.test", "42"]] });
  const circular = {};
  circular.self = circular;
  assert.equal(writeJson("xpn.test", circular), false);
  assert.equal(writeJson("xpn.test", undefined), false);
  assert.equal(memory.get("xpn.test"), "42");
});
