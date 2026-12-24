// Sharing words and a link: the phone's own share sheet where there is one,
// the clipboard otherwise, and when neither works, the words in a sheet of
// their own, selected, to copy by hand (ManualShare, ui.jsx).

import { Capacitor } from "@capacitor/core";
import { track } from "./analytics.js";
import { createStore } from "./storage.js";
import { showToast } from "./toast.js";

// What that last sheet holds, { title, text }, or null while it is closed.
export const manualShare = createStore(null);

// Android's web view has no share sheet (navigator.share), so the Android app
// opens the phone's through Capacitor's plugin. Rejects where there is none,
// and when the listener closes it.
async function openShareSheet(what) {
  if (Capacitor.getPlatform() !== "android") return navigator.share(what);
  const { Share } = await import("@capacitor/share");
  return Share.share(what);
}
const wasClosed = (error) => error.name === "AbortError" || /cancel/i.test(error.message);

export async function share(title, text, url) {
  try {
    // The sheet shows how it went, so nothing is said after it.
    await openShareSheet(url ? { title, text, url } : { title, text });
    track("share", { method: "share_sheet" });
    return;
  } catch (error) {
    if (wasClosed(error)) return;
  }
  const words = url ? `${text}\n${url}` : text;
  try {
    await navigator.clipboard.writeText(words);
    track("share", { method: "clipboard" });
    showToast("Copied to clipboard.");
  } catch {
    track("share", { method: "manual" });
    manualShare.set({ title, text: words });
  }
}
