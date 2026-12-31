// The two sheets the player opens: itself, full size (components/FullPlayer.jsx),
// and where it plays (components/OutputSheet.jsx).
import { createStore } from "./storage.js";
import { chooseAudioOutput, chooseEpisodeOutput } from "./hooks/usePlayer.js";

// Up to here the player's bar is the mini player, which opens full size
// (styles/player-bar.css); on a laptop it has everything on it already.
export const MINI = "(max-width: 1200px)";
export const isMini = () => Boolean(window.matchMedia?.(MINI).matches);

// Closed (null), or how it was opened: by a "tap" it rises on its own, and in
// a "pull" it is under a finger (hooks/usePullUp.js).
export const fullPlayer = createStore(null);

// Closed (null), or whose sound it moves: the station's ("live") or the
// "episode"'s.
export const outputSheet = createStore(null);
// On a laptop, the system's picker straight away.
export function openOutput(source = "live") {
  if (isMini()) outputSheet.set(source);
  else if (source === "episode") chooseEpisodeOutput();
  else chooseAudioOutput();
}
