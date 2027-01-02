import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRoute, routeHash } from "../hooks/useRoute.js";

const route = (screen, showId = null, episodeId = null, videoId = null, live = false) => ({
  screen,
  storyId: null,
  showId,
  episodeId,
  videoId,
  live,
  hostId: null,
  concertId: null,
});

test("routes parse, round-trip, and fall back to Listen", () => {
  assert.deepEqual(parseRoute(""), route("listen"));
  assert.deepEqual(parseRoute("#/nonsense"), route("listen"));
  assert.deepEqual(
    parseRoute("#/favorites/show/worldcafe/episode/a-b"),
    route("favorites", "worldcafe", "a-b"),
  );
  assert.equal(parseRoute("#/shows/episode/x").episodeId, null, "episode needs a show");
  for (const hash of ["#/settings", "#/shows/show/funky", "#/favorites/show/x%20y/episode/e"]) {
    assert.equal(routeHash(parseRoute(hash)), hash);
  }
});

test("a video opens over a screen, by its Brightcove id", () => {
  assert.deepEqual(parseRoute("#/shows/video/6406083303112"), {
    ...route("shows"),
    videoId: "6406083303112",
  });
  assert.equal(parseRoute("#/shows/video/not-an-id").videoId, null);
  assert.equal(
    routeHash(route("listen", null, null, "6406083303112")),
    "#/listen/video/6406083303112",
  );
});

test("the live video is a route too, so Back closes it", () => {
  assert.deepEqual(parseRoute("#/concerts/live"), route("concerts", null, null, null, true));
  assert.equal(routeHash(parseRoute("#/listen/live")), "#/listen/live");
  assert.equal(parseRoute("#/listen").live, false);
});

test("a malformed shared link falls back instead of throwing", () => {
  assert.doesNotThrow(() => parseRoute("#/shows/show/100%"));
  assert.deepEqual(parseRoute("#/shows/show/100%"), route("shows"));
});

test("a host's sheet is a route, over the screen it opened from", () => {
  assert.deepEqual(parseRoute("#/shows/host/raina-douris"), {
    ...route("shows"),
    hostId: "raina-douris",
  });
  assert.equal(parseRoute("#/shows/host").hostId, null);
  assert.equal(routeHash(parseRoute("#/listen/host/dan-reed")), "#/listen/host/dan-reed");
});

test("a concert's sheet is a route, so Back closes it and a link opens it", () => {
  const route = parseRoute("#/concerts/concert/12345");
  assert.equal(route.screen, "concerts");
  assert.equal(route.concertId, "12345");
  assert.equal(routeHash(route), "#/concerts/concert/12345");
  assert.equal(parseRoute("#/favorites/concert/a%20b").concertId, "a b");
});

test("a story is a route, and what opens over it keeps it beneath", () => {
  assert.deepEqual(parseRoute("#/listen/story/523110"), { ...route("listen"), storyId: "523110" });
  assert.equal(parseRoute("#/stories/story/not-an-id").storyId, null);
  const hash = "#/stories/story/523110/show/worldcafe/episode/a-b";
  assert.deepEqual(parseRoute(hash), {
    ...route("stories", "worldcafe", "a-b"),
    storyId: "523110",
  });
  for (const open of [hash, "#/listen/story/5", "#/listen/story/5/host/dan-reed"]) {
    assert.equal(routeHash(parseRoute(open)), open);
  }
});

test("navigation from the full player replaces its history entry synchronously on Android", async (t) => {
  const { openScreen } = await import("../hooks/useRoute.js");
  let transitioned = 0;
  let replaced = 0;
  let pushed = 0;
  let backed = 0;
  const location = { hash: "#/shows" };
  const history = {
    state: { player: true, depth: 0 },
    replaceState(state, _, hash) {
      replaced++;
      this.state = state;
      location.hash = hash;
    },
    pushState() {
      pushed++;
    },
    back() {
      backed++;
    },
  };
  globalThis.window = {
    location,
    history,
    scrollTo() {},
    dispatchEvent() {},
    Capacitor: { getPlatform: () => "android" },
    matchMedia: () => ({ matches: false }),
  };
  globalThis.document = {
    visibilityState: "visible",
    startViewTransition() {
      transitioned++;
      return { ready: Promise.resolve() };
    },
  };
  globalThis.PopStateEvent = class {};
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.PopStateEvent;
  });
  openScreen("listen");
  assert.equal(transitioned, 0);
  assert.equal(replaced, 1);
  assert.equal(pushed, 0);
  assert.equal(location.hash, "#/listen");
  assert.equal(history.state.player, undefined);
  history.state.player = true;
  openScreen("listen");
  assert.equal(backed, 1);
});

// A small stand-in for the browser's history, with entries and popstate.
function fakeBrowser(t, start) {
  const listeners = [];
  const entries = [{ state: start.state, hash: start.hash }];
  let at = 0;
  const location = {
    get hash() {
      return entries[at].hash;
    },
  };
  const fire = () => {
    for (const { fn, once } of [...listeners]) {
      if (once) listeners.splice(listeners.indexOf(listeners.find((l) => l.fn === fn)), 1);
      fn();
    }
  };
  const history = {
    get state() {
      return entries[at].state;
    },
    pushState(state, _, hash) {
      entries.splice(at + 1);
      entries.push({ state, hash: hash ?? entries[at].hash });
      at++;
    },
    replaceState(state, _, hash) {
      entries[at] = { state, hash: hash ?? entries[at].hash };
    },
    go(n) {
      at = Math.max(0, Math.min(entries.length - 1, at + n));
      fire();
    },
    back() {
      this.go(-1);
    },
  };
  globalThis.window = {
    location,
    history,
    scrollY: 0,
    scrollTo() {},
    addEventListener(type, fn, options) {
      if (type === "popstate") listeners.push({ fn, once: Boolean(options?.once) });
    },
    removeEventListener() {},
    dispatchEvent() {},
    Capacitor: { getPlatform: () => "ios" },
    matchMedia: () => ({ matches: false }),
  };
  globalThis.document = { visibilityState: "visible" };
  globalThis.PopStateEvent = class {};
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.PopStateEvent;
  });
  return { entries, history, at: () => at };
}

test("a page opened from Connect over the full player takes the player's place", async (t) => {
  const { openShow } = await import("../hooks/useRoute.js");
  const browser = fakeBrowser(t, { hash: "#/listen", state: { depth: 0 } });
  browser.history.pushState({ depth: 0, player: true }, "");
  browser.history.pushState({ depth: 0, player: true, output: "live" }, "");
  openShow("worldcafe");
  assert.equal(browser.at(), 1, "in the player's entry");
  assert.equal(globalThis.window.location.hash, "#/listen/show/worldcafe");
  assert.equal(browser.history.state.player, undefined);
  browser.history.back();
  assert.equal(
    globalThis.window.location.hash,
    "#/listen",
    "Back returns to the page, not the player",
  );
});

test("a story opened from a show's sheet over a story stands at the sheet's depth", async (t) => {
  const { openStory, openShow, closeConcert } = await import("../hooks/useRoute.js");
  const browser = fakeBrowser(t, { hash: "#/listen", state: { depth: 0 } });
  openStory("101");
  openShow("worldcafe");
  openStory("202");
  assert.equal(globalThis.window.location.hash, "#/listen/story/202");
  openShow("funky");
  closeConcert();
  assert.equal(
    globalThis.window.location.hash,
    "#/listen/story/202",
    "closing the sheet returns to it",
  );
  assert.ok(browser.at() >= 0);
});

test("repeated detail opens add only one history entry", async (t) => {
  const { openConcert, openShow, openStory } = await import("../hooks/useRoute.js");
  const browser = fakeBrowser(t, { hash: "#/concerts", state: { depth: 0 } });
  for (const [open, value] of [
    [openConcert, "100"],
    [openShow, "worldcafe"],
    [openStory, "900"],
  ]) {
    open(value);
    open(value);
    assert.equal(browser.at(), 1);
    assert.equal(browser.history.state.depth, 1);
    browser.history.back();
    assert.equal(globalThis.window.location.hash, "#/concerts");
  }
});
