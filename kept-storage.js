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

// Set while the copy couldn't be read at launch: what was saved in that
// session is then merged with the copy next time, rather than replacing it.
const UNRESTORED_KEY = "xpn.kept.unrestored";

// Favorites saved in a session that couldn't read the copy are added to it,
// not swapped for it: each list keeps the copy's items and the new ones.
const MERGE = {
  "xpn.favorites.v1": (local, copy) => {
    const a = JSON.parse(local);
    const b = JSON.parse(copy);
    if (!a || typeof a !== "object" || !b || typeof b !== "object") return local;
    const merged = { ...b };
    for (const [type, bucket] of Object.entries(a)) {
      merged[type] = { ...(b[type] || {}), ...(bucket || {}) };
    }
    return JSON.stringify(merged);
  },
};

// Puts back what localStorage has lost. Resolves to whether the copy could be
// read: if not, it's left alone this session, so the empty defaults the app
// starts with never replace it, and it's looked at again at the next launch.
export async function restoreKept({ api, storage, timeout = 2000 }) {
  let timer;
  const unrestored = storage.getItem(UNRESTORED_KEY) !== null;
  try {
    const copies = await Promise.race([
      Promise.all(KEPT_KEYS.map(async (key) => [key, (await api.get({ key })).value])),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("The phone's storage didn't answer")), timeout);
      }),
    ]);
    for (const [key, value] of copies) {
      if (value == null) continue;
      const local = storage.getItem(key);
      if (local === null) storage.setItem(key, value);
      else if (unrestored && MERGE[key]) {
        try {
          storage.setItem(key, MERGE[key](local, value));
        } catch {
          // A damaged value: the one here stays.
        }
      }
    }
    storage.removeItem(UNRESTORED_KEY);
    return true;
  } catch {
    try {
      storage.setItem(UNRESTORED_KEY, "1");
    } catch {
      // No room to remember it: the copy is still left alone this session.
    }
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
