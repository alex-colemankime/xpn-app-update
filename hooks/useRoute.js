import { useSyncExternalStore } from "react";
import { CONCERTS_ENABLED, VIDEOS_ENABLED } from "../config.js";
import { reduced } from "../motion.js";

// Hash routes, so the browser and Android back buttons step back through
// screens and close the show sheet, and any screen can be linked to:
//   #/shows                                a screen
//   #/favorites/show/worldcafe             a show, open over that screen
//   #/favorites/show/worldcafe/episode/x   one of its episodes
//   #/shows/host/raina-douris              a host, the same way
//   #/videos/video/6406083303112           a video, full screen over that screen
//   #/listen/live                          the station's live video, the same way
//   #/stories/story/523110                 a story, the same way
//   #/stories/story/523110/host/john-morrison   any of the above, over a story
// Hash routing needs no server rewrites, so it works on GitHub Pages and in
// the Capacitor webview alike.

const SCREENS = [
  "listen",
  "favorites",
  "shows",
  "settings",
  "stories",
  ...(VIDEOS_ENABLED ? ["videos"] : []),
  ...(CONCERTS_ENABLED ? ["concerts"] : []),
];

export function parseRoute(hash) {
  const parts = String(hash || "")
    .replace(/^#\/?/, "")
    .split("/")
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return ""; // a malformed escape reads as a missing segment
      }
    });
  const screen = SCREENS.includes(parts[0]) ? parts[0] : "listen";
  const storyId = parts[1] === "story" && /^\d+$/.test(parts[2] || "") ? parts[2] : null;
  // Whatever else is open is over the story.
  if (storyId) parts.splice(1, 2);
  const showId = parts[1] === "show" && parts[2] ? parts[2] : null;
  const episodeId = showId && parts[3] === "episode" && parts[4] ? parts[4] : null;
  const videoId = parts[1] === "video" && /^\d+$/.test(parts[2] || "") ? parts[2] : null;
  const live = parts[1] === "live";
  const hostId = parts[1] === "host" && parts[2] ? parts[2] : null;
  const concertId = parts[1] === "concert" && parts[2] ? parts[2] : null;
  return { screen, storyId, showId, episodeId, videoId, live, hostId, concertId };
}

export function routeHash(route) {
  const { screen, storyId, showId, episodeId, videoId, live, hostId, concertId } = route;
  let hash = `#/${screen}`;
  if (storyId) hash += `/story/${encodeURIComponent(storyId)}`;
  if (videoId) return `${hash}/video/${encodeURIComponent(videoId)}`;
  if (live) return `${hash}/live`;
  if (hostId) return `${hash}/host/${encodeURIComponent(hostId)}`;
  if (concertId) return `${hash}/concert/${encodeURIComponent(concertId)}`;
  if (showId) hash += `/show/${encodeURIComponent(showId)}`;
  if (showId && episodeId) hash += `/episode/${encodeURIComponent(episodeId)}`;
  return hash;
}

// How far down each screen was when the listener left it, so coming back
// returns there (App.jsx). Noted at the moment of leaving: before the app's
// own navigation changes the address, and, for Back and Forward, from the
// browser's own event, which reaches this listener (added first, as the app
// loads) before the screen changes. Nothing is noted while scrolling.
const places = new Map();
let shownScreen = typeof window === "undefined" ? "" : parseRoute(window.location.hash).screen;
const leaving = (next) => {
  if (next === shownScreen) return;
  places.set(shownScreen, window.scrollY);
  shownScreen = next;
};
export const placeOf = (screen) => places.get(screen) || 0;
if (typeof window !== "undefined") {
  const followAddress = () => leaving(parseRoute(window.location.hash).screen);
  window.addEventListener("popstate", followAddress);
  window.addEventListener("hashchange", followAddress);
}

const subscribe = (listener) => {
  window.addEventListener("hashchange", listener);
  window.addEventListener("popstate", listener);
  return () => {
    window.removeEventListener("hashchange", listener);
    window.removeEventListener("popstate", listener);
  };
};
const getHash = () => window.location.hash;

// history.state.depth counts sheet entries pushed on top of a screen, so
// closing the sheet can return to the screen in one step however deep the
// listener went, and a sheet opened from a shared link closes in place
// instead of navigating out of the app.
const depth = () => window.history.state?.depth || 0;
// The full player's own entry, over the page's (player-sheets.js), so Back
// closes it. A page opened from it takes that entry's place, and a page's state
// never says it.
const onPlayer = () => Boolean(window.history.state?.player);
// The current entry's state as it is, for a replace that stands in for it.
const entryState = () => {
  const state = { ...(window.history.state ?? { depth: depth() }) };
  delete state.player;
  delete state.output;
  return state;
};
// What a sheet opens over and closes back to: the screen, with the story that
// is open on it (its entry's own depth, `story`, is kept in those above it).
const beneath = () => ({ screen: current().screen, storyId: current().storyId });
const storyDepth = () => window.history.state?.story || 0;
const above = (more) => ({ depth: depth() + 1, story: storyDepth(), ...more });
// pushState and replaceState fire no event of their own.
const announce = () => window.dispatchEvent(new PopStateEvent("popstate"));
const push = (route, state) => {
  const hash = routeHash(route);
  // A slow-to-load detail can be tapped twice. It is still one page in
  // history; do not make the listener press Back twice to leave it.
  if (hash === getHash() && !onPlayer() && !window.history.state?.output) return;
  // Record a show or host sheet's place in its own entry before a child replaces
  // it. Going Back restores that entry, not a global scroll remembered
  // from an unrelated visit to the same detail.
  if ((current().showId || current().hostId) && !onPlayer() && !window.history.state?.output) {
    const sheet = document.querySelector?.(
      "dialog[data-show-detail][open], dialog.host-sheet[open]",
    );
    if (sheet) {
      const controls = [...sheet.querySelectorAll("button, a[href], input")];
      window.history.replaceState(
        {
          ...entryState(),
          detailPlace: { top: sheet.scrollTop, focus: controls.indexOf(document.activeElement) },
        },
        "",
        getHash(),
      );
    }
  }
  // Connect over the full player: two entries of their own. The page takes
  // the player's place, as it does with the player alone, so Back doesn't
  // reopen the player: step back off Connect's, then replace the player's.
  // The screen is left once back on the player's entry, which still has the
  // old screen's address: left before, that step back would file this
  // screen's scroll under the new one.
  if (onPlayer() && window.history.state?.output) {
    const over = () => {
      leaving(route.screen);
      window.history.replaceState(state, "", routeHash(route));
      announce();
    };
    window.addEventListener("popstate", over, { once: true });
    window.history.back();
    return;
  }
  leaving(route.screen);
  window.history[onPlayer() || window.history.state?.output ? "replaceState" : "pushState"](
    state,
    "",
    routeHash(route),
  );
  announce();
};
const replace = (route, state = { depth: depth() }) => {
  leaving(route.screen);
  window.history.replaceState(state, "", routeHash(route));
  announce();
};

// The actions read the route at the moment they run, so they never change
// identity and screens that receive them need not re-render.
const current = () => parseRoute(getHash());
const actions = {
  navigate(screen) {
    const route = current();
    // The screen already in front, chosen again (its tab, or the logo):
    // back to its top, as a phone's tab bar does.
    if (
      screen === route.screen &&
      !route.showId &&
      !route.hostId &&
      !route.concertId &&
      !route.storyId &&
      !route.videoId &&
      !route.live
    ) {
      window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
      const overlays = Number(onPlayer()) + Number(Boolean(window.history.state?.output));
      if (overlays === 1) window.history.back();
      else if (overlays > 1) window.history.go(-overlays);
      return;
    }
    // Chosen from a story open on it (the player's song, for Listen): the
    // top too, there by the time the story has slid away.
    if (screen === route.screen && route.storyId) window.scrollTo({ top: 0 });
    // The screen it came from, so Settings can step back to it.
    push({ screen }, { depth: 0, from: route.screen });
  },
  // For a screen that isn't there: this one takes its place in the history
  // too, so Back doesn't return to it.
  redirect(screen) {
    replace({ screen }, { depth: 0 });
  },
  // The Settings key: opens Settings, and pressed again in Settings, goes
  // back where the listener was (Back, so the history doesn't grow), or to
  // Listen when Settings was opened directly.
  toggleSettings() {
    const route = current();
    if (route.screen !== "settings") return actions.navigate("settings");
    const from = window.history.state?.from;
    if (
      from &&
      from !== "settings" &&
      !route.showId &&
      !route.hostId &&
      !route.concertId &&
      !depth()
    )
      window.history.back();
    else actions.navigate(from && from !== "settings" ? from : "listen");
  },
  openShow(showId, episodeId = null) {
    push({ ...beneath(), showId, episodeId }, above());
  },
  // A host's sheet, the same way: from a show's, Back returns to the show.
  openHost(hostId) {
    push({ ...beneath(), hostId }, above());
  },
  // A concert's sheet, over the list it was opened from, so Back closes it
  // and a link can open it.
  openConcert(concertId) {
    push({ ...beneath(), concertId }, above());
  },
  // An episode's page (opened from the mini player) gives way to its show's.
  // The entry keeps its state, so closing the show still stops at a story
  // under it.
  closeEpisode() {
    replace({ ...current(), episodeId: null }, entryState());
  },
  // Closes a show's sheet, a host's or a concert's, however many deep, back
  // to the story they were opened from if there is one.
  closeShow() {
    const d = depth() - storyDepth();
    if (d > 0) window.history.go(-d);
    else replace(beneath(), { depth: 0 });
  },
  // A story opens over the screen; one of its "More stories" takes its
  // place, so Back always closes it.
  openStory(storyId) {
    const { screen, storyId: open } = current();
    if (open === storyId && onPlayer()) return window.history.back();
    if (getHash() === routeHash({ screen, storyId })) return;
    // From the full player over a story, though, it goes over that one.
    // In place of a sheet over the story (a show's, a host's), it stands at
    // that sheet's depth, so closing a sheet over it returns to it.
    if (open && !onPlayer()) replace({ screen, storyId }, { ...entryState(), story: depth() });
    else push({ screen, storyId }, above({ story: depth() + 1 }));
  },
  closeStory() {
    const d = depth();
    if (d > 0) window.history.go(-d);
    else replace({ screen: current().screen }, { depth: 0 });
  },
  // A video opens over the screen (from a show's sheet too, which Back then
  // returns to); picking the next one replaces it, so Back always closes.
  // The live video works the same way.
  // Replacing one video with another keeps the entry's own state, so Close
  // still knows to step Back.
  openVideo(videoId) {
    const route = current();
    if (route.videoId === videoId && !onPlayer()) return;
    if (route.videoId || route.live) replace({ ...beneath(), videoId }, entryState());
    else push({ ...beneath(), videoId }, above({ fromScreen: true }));
  },
  openLive() {
    const route = current();
    if (route.live) return;
    if (route.videoId) replace({ ...beneath(), live: true }, entryState());
    else push({ ...beneath(), live: true }, above({ fromScreen: true }));
  },
  closeVideo() {
    if (window.history.state?.fromScreen) window.history.back();
    else replace(beneath(), { depth: 0 });
  },
};

// A show opened from outside a screen's props (a song's sheet).
export const openShow = (showId) => actions.openShow(showId);
export const openStory = (storyId) => actions.openStory(storyId);
// A screen, from a list on another ("More stories" on Listen).
export const openScreen = (screen) => actions.navigate(screen);
// The other view of a tab, in this one's place (Discover: Read, Watch).
export const switchTo = (screen) => actions.redirect(screen);

export const openConcert = (concertId) => actions.openConcert(concertId);
export const closeConcert = () => actions.closeShow();

export function useRoute() {
  const route = parseRoute(useSyncExternalStore(subscribe, getHash));
  return { ...route, ...actions };
}
