// Sharing (share.js): the phone's share sheet, the clipboard, and copying by
// hand, in that order, and nothing at all when the listener closes the sheet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeWindow } from "./fake-window.mjs";

fakeWindow();
// The Android app's bridge to the share plugin, as Capacitor sets it up.
let android = async () => ({ activityType: "" });
const sent = [];
globalThis.Capacitor = {
  PluginHeaders: [{ name: "Share", methods: [{ name: "share", rtype: "promise" }] }],
  nativePromise(plugin, method, options) {
    sent.push([plugin, method, options]);
    return android();
  },
};
const { manualShare, share } = await import("../share.js");
const { getToast, showToast } = await import("../toast.js");

// A device: the app or a browser, and what its share sheet and clipboard do.
const missing = async () => {
  throw new TypeError("Not there");
};
function device({ app = false, sheet = missing, clipboard = missing }) {
  sent.length = 0;
  showToast("");
  manualShare.set(null);
  if (app) globalThis.androidBridge = {};
  else delete globalThis.androidBridge;
  android = sheet;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      share: app ? undefined : (what) => (sent.push(["browser", what]), sheet()),
      clipboard: { writeText: (text) => (sent.push(["clipboard", text]), clipboard()) },
    },
  });
}
const fine = async () => {};
const song = ["Space Song", "Space Song by Beach House", "https://xpn.org/wxpn-playlists/"];
const inWords = "Space Song by Beach House\nhttps://xpn.org/wxpn-playlists/";
const what = { title: song[0], text: song[1], url: song[2] };

test("the browser's share sheet opens, and nothing is said after it", async () => {
  device({ sheet: fine, clipboard: fine });
  await share(...song);
  assert.deepEqual(sent, [["browser", what]]);
  assert.equal(getToast().text, "");
});

test("the Android app, whose web view has no share sheet, opens the phone's", async () => {
  device({ app: true, sheet: fine, clipboard: fine });
  await share(...song);
  assert.deepEqual(sent, [["Share", "share", what]]);
});

test("a sheet closed without sharing copies nothing", async () => {
  const closed = (error) => async () => {
    throw error;
  };
  device({ sheet: closed(new DOMException("", "AbortError")), clipboard: fine });
  await share(...song);
  assert.equal(sent.length, 1);
  device({ app: true, sheet: closed(new Error("Share canceled")), clipboard: fine });
  await share(...song);
  assert.equal(sent.length, 1);
  assert.equal(getToast().text, "");
});

test("without a share sheet the words are copied, and without that shown to copy", async () => {
  device({ clipboard: fine });
  await share(...song);
  assert.deepEqual(sent.at(-1), ["clipboard", inWords]);
  assert.equal(getToast().text, "Copied to clipboard.");
  assert.equal(manualShare.getSnapshot(), null);
  device({});
  await share("My WXPN discoveries", "Space Song — Beach House");
  assert.deepEqual(manualShare.getSnapshot(), {
    title: "My WXPN discoveries",
    text: "Space Song — Beach House",
  });
});
