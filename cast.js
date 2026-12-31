// Playing on another device: AirPlay on Apple devices (the iPhone and iPad
// apps, Safari), Google Cast in Chrome. Both are the platform's own picker,
// opened from an <audio> element; the app streams the same URL either way.
// The Android app's WebView has neither: it casts through the app's own
// plugin (CastPlugin.kt, wired up in player.js), the live stations only.

import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { createStore } from "./storage.js";

export const NATIVE_CAST = Capacitor.getPlatform() === "android";

// What this device offers, from an audio element: "airplay", "cast" or null.
// Safari has both APIs; its picker is AirPlay, so that's checked first.
export function castKind(audio) {
  if (typeof audio?.webkitShowPlaybackTargetPicker === "function") return "airplay";
  if (typeof audio?.remote?.prompt === "function") return "cast";
  return null;
}

// The device's offer, once: every audio element on a device has the same.
export const CAST_KIND = NATIVE_CAST
  ? "cast"
  : typeof document === "undefined"
    ? null
    : castKind(document.createElement("audio"));

// The feature's one name, on every button and row that opens the picker
// (the system's own picker has the AirPlay or Cast glyph).
export const CAST_NAME = "Play on another device";

// Opens the picker for this element. Rejects where there's none.
export async function promptCast(audio) {
  if (typeof audio?.webkitShowPlaybackTargetPicker === "function")
    return audio.webkitShowPlaybackTargetPicker();
  if (typeof audio?.remote?.prompt === "function") return audio.remote.prompt();
  throw new Error("Playing on another device isn't available here.");
}

// Whether the sound is on another device now. The picker is the platform's own,
// and says only that, not which one: no app may ask an iPhone, or Chrome, for
// the devices around it or the name of the one chosen. (The Android app's
// plugin can: player.js, castRoutes.)
const away = new Set();
const elsewhere = createStore(false);
export const useElsewhere = () =>
  useSyncExternalStore(elsewhere.subscribe, elsewhere.getSnapshot, () => false);

// Follows an audio element there and back.
export function followOutput(audio) {
  const say = (on) => {
    if (on) away.add(audio);
    else away.delete(audio);
    elsewhere.set(away.size > 0);
  };
  const kind = castKind(audio);
  if (kind === "airplay")
    audio.addEventListener?.("webkitcurrentplaybacktargetiswirelesschanged", () =>
      say(Boolean(audio.webkitCurrentPlaybackTargetIsWireless)),
    );
  else if (kind === "cast") {
    audio.remote.addEventListener?.("connect", () => say(true));
    audio.remote.addEventListener?.("disconnect", () => say(false));
  }
  return audio;
}

// What the listener calls the device in their hand.
export function thisDevice({ userAgent = "", maxTouchPoints = 0 } = globalThis.navigator || {}) {
  if (/iPhone/.test(userAgent)) return "This iPhone";
  // An iPad says it is a Mac, but no Mac has a touch screen.
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1))
    return "This iPad";
  return /Android/.test(userAgent) ? "This phone" : "This computer";
}
