import { test } from "node:test";
import assert from "node:assert/strict";

// The phone apps' bridge to CapacitorHttp, as Capacitor sets it up.
let answer;
const asked = [];
globalThis.Capacitor = {
  PluginHeaders: [{ name: "CapacitorHttp", methods: [{ name: "get", rtype: "promise" }] }],
  nativePromise: async (plugin, method, { url }) => (asked.push(url), answer),
};
const { siteFetch, withTimeout } = await import("../net.js");

function olderBrowser(t) {
  const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, "any");
  Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true });
  t.after(() => Object.defineProperty(AbortSignal, "any", descriptor));
  t.mock.timers.enable({ apis: ["setTimeout"] });
}

test("requests still time out without AbortSignal.any", (t) => {
  olderBrowser(t);
  const signal = withTimeout(undefined, 1000);
  assert.equal(signal.aborted, false);
  t.mock.timers.tick(1000);
  assert.equal(signal.aborted, true);
  assert.equal(signal.reason.name, "TimeoutError");
});

test("caller cancellation is forwarded without waiting for the timeout", (t) => {
  olderBrowser(t);
  const parent = new AbortController();
  const signal = withTimeout(parent.signal, 1000);
  parent.abort(new Error("screen closed"));
  assert.equal(signal.aborted, true);
  assert.equal(signal.reason, parent.signal.reason);
  t.mock.timers.tick(1000);
  assert.equal(signal.reason, parent.signal.reason);
});

test("a previously cancelled request stays cancelled", () => {
  const parent = new AbortController();
  parent.abort();
  assert.equal(withTimeout(parent.signal).aborted, true);
});

test("in the phone apps the phone reads another site, never the web view", async (t) => {
  const page = t.mock.method(globalThis, "fetch", async () => new Response("from the web view"));
  assert.equal(await (await siteFetch("https://xpn.org/a")).text(), "from the web view");
  assert.deepEqual(asked, [], "a browser asks for itself");

  globalThis.androidBridge = {};
  t.after(() => delete globalThis.androidBridge);
  // It hands JSON over already read, and anything else as text.
  answer = { status: 200, data: { events: [1] } };
  const calendar = await siteFetch("https://xpn.org/events");
  assert.equal(calendar.ok, true);
  assert.deepEqual(await calendar.json(), { events: [1] });
  answer = { status: 404, data: "<p>Gone</p>" };
  const gone = await siteFetch("https://xpn.org/gone");
  assert.deepEqual([gone.ok, gone.status, await gone.text()], [false, 404, "<p>Gone</p>"]);
  assert.deepEqual(asked, ["https://xpn.org/events", "https://xpn.org/gone"]);
  assert.equal(page.mock.callCount(), 1);

  // The phone can't be told to stop, so an answer nobody waits for is dropped.
  const closed = new AbortController();
  const late = siteFetch("https://xpn.org/late", closed.signal);
  closed.abort();
  await assert.rejects(late, { name: "AbortError" });
});

test("an already cancelled native request never crosses the bridge", async (t) => {
  globalThis.androidBridge = {};
  t.after(() => delete globalThis.androidBridge);
  const before = asked.length;
  const closed = new AbortController();
  closed.abort();
  await assert.rejects(siteFetch("https://xpn.org/never", closed.signal), { name: "AbortError" });
  assert.equal(asked.length, before);
});
