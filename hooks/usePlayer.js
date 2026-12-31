import { useSyncExternalStore } from "react";
import { castEpisode } from "../episode-player.js";
import {
  getCastRoutes,
  getPlayerSnapshot,
  getSleepEndsAt,
  getVolume,
  isConnecting,
  promptCast,
  subscribeCastRoutes,
  subscribePlayer,
  subscribeSleep,
  subscribeVolume,
} from "../player.js";
import { CAST_KIND, thisDevice, useElsewhere } from "../cast.js";
import { STREAMS } from "../streams.js";
import { showToast } from "../toast.js";

// Playback state for any component, without threading props through the app.
export function usePlayer() {
  const state = useSyncExternalStore(subscribePlayer, getPlayerSnapshot);
  return { ...state, station: STREAMS[state.streamId], connecting: isConnecting(state.status) };
}

export const useVolume = () => useSyncExternalStore(subscribeVolume, getVolume);

// When the sleep timer will stop playback (epoch ms), or null.
export const useSleepTimer = () => useSyncExternalStore(subscribeSleep, getSleepEndsAt);

// Opens the system picker for AirPlay or Google Cast (cast.js): for the
// station, or with `open`, another player's (the episode's).
async function choose(open) {
  try {
    await open();
  } catch (error) {
    // Closing the picker without choosing isn't a failure.
    if (error.name !== "NotAllowedError" && error.name !== "AbortError") {
      showToast(
        "No speakers or TVs found. Check they’re on and on the same Wi‑Fi, or use your device’s audio controls.",
      );
    }
  }
}
export const chooseAudioOutput = () => choose(promptCast);
export const chooseEpisodeOutput = () => choose(castEpisode);

export const useCastRoutes = () => useSyncExternalStore(subscribeCastRoutes, getCastRoutes);

// Where the sound is: the name of it, and whether that is another device.
export function useOutput() {
  const { castDevice } = usePlayer();
  const elsewhere = useElsewhere();
  if (castDevice) return { name: castDevice, away: true };
  // Which one, only the system knows (cast.js).
  if (elsewhere)
    return { name: CAST_KIND === "airplay" ? "AirPlay" : "Your Cast device", away: true };
  return { name: thisDevice(), away: false };
}
