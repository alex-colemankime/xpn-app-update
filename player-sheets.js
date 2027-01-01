// The two sheets the player opens: itself, full size (components/FullPlayer.jsx),
// and where it plays (components/OutputSheet.jsx).
import { createStore } from "./storage.js";
import { closeHoldMenu } from "./hold.js";
import { chooseAudioOutput, chooseEpisodeOutput } from "./hooks/usePlayer.js";

// Up to here the player's bar is the mini player, which opens full size
// (styles/player-bar.css); on a laptop it has everything on it already.
export const isMini = () => Boolean(window.matchMedia?.("(max-width: 1200px)").matches);

// Closed (null), or how it was opened: by a "tap" it rises on its own, and in
// a "pull" it is under a finger (hooks/usePullUp.js).
export const fullPlayer = createStore(null);

// Open, it has an entry of its own in the history, at the page's address, so
// Back closes it and stays on the page. One pulled up has it once it is let go.
export function holdFullPlayer() {
  if (!fullPlayer.getSnapshot() || window.history.state?.player) return;
  window.history.pushState({ ...window.history.state, player: true }, "");
}
export function openFullPlayer() {
  fullPlayer.set("tap");
  holdFullPlayer();
}
export function closeFullPlayer() {
  if (!fullPlayer.getSnapshot()) return;
  fullPlayer.set(null);
  if (window.history.state?.player) window.history.back();
}

// Closed (null), or whose sound it moves: the station's ("live") or the
// "episode"'s.
export const outputSheet = createStore(null);

// Whatever else changes the page (Back, a notice's key, a link, a reminder)
// closes both, so the page it leads to is in front. Back/Forward between
// their own entries restores only the sheet associated with that entry.
function followAddress() {
  const { player, output } = window.history.state || {};
  if (!player) {
    if (fullPlayer.getSnapshot()) closeHoldMenu();
    fullPlayer.set(null);
  } else if (!fullPlayer.getSnapshot() && isMini()) fullPlayer.set("tap");
  outputSheet.set(isMini() && (output === "live" || output === "episode") ? output : null);
}
if (typeof window !== "undefined") {
  // Loaded again while it was open: the page, without it.
  if (window.history.state?.player || window.history.state?.output) {
    const state = { ...window.history.state };
    delete state.player;
    delete state.output;
    window.history.replaceState(state, "");
  }
  window.addEventListener("popstate", followAddress);
  window.addEventListener("hashchange", followAddress);
}

// On a laptop, the system's picker straight away.
export function openOutput(source = "live") {
  if (isMini()) {
    // Like the full player, Connect is one step in Back/Forward history.
    const state = { ...window.history.state, output: source };
    window.history[window.history.state?.output ? "replaceState" : "pushState"](state, "");
    outputSheet.set(source);
  } else if (source === "episode") chooseEpisodeOutput();
  else chooseAudioOutput();
}

export function closeOutput() {
  if (!outputSheet.getSnapshot()) return;
  outputSheet.set(null);
  if (window.history.state?.output) window.history.back();
}
