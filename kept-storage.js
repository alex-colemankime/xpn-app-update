import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

// What a listener saved or chose, and where they are in each episode. iOS may
// clear a web view's localStorage when space runs low, so the phone apps keep
// a second copy of these in the phone's own storage. Caches aren't copied.
const KEPT_KEYS = [
  "xpn.favorites.v1",
  "xpn.episodes.progress",
  "xpn.alarm.v1",
  "xpn.reminders",
  "xpn.alerts",
  "xpn.concertAlerts.v1",
  "xpn.appearance",
  "xpn.volume",
  "xpn.onboarded",
  "xpn.analytics",
];

// Puts back what localStorage has lost. Resolves to whether the copy could be
// read: if not, it's left alone this session, so the empty defaults the app
// starts with never replace it.
export async function restoreKept({ api, storage, timeout = 2000 }) {
  let timer;
  try {
    const copies = await Promise.race([
      Promise.all(KEPT_KEYS.map(async (key) => [key, (await api.get({ key })).value])),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("The phone's storage didn't answer")), timeout);
      }),
    ]);
    for (const [key, value] of copies) {
      if (value != null && storage.getItem(key) === null) storage.setItem(key, value);
    }
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

let keeping = false;

// Phone apps only, and before anything else loads (start.js): modules read
// their saved state as they load.
export async function startKeeping() {
  if (!Capacitor.isNativePlatform()) return;
  keeping = await restoreKept({ api: Preferences, storage: window.localStorage });
}

// The second copy of a value being saved (storage.js, writeJson).
export function keepCopy(key, text) {
  if (keeping && KEPT_KEYS.includes(key)) {
    Preferences.set({ key, value: text }).catch(() => {});
  }
}
