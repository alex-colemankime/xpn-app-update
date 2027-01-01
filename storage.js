import { useSyncExternalStore } from "react";
import { keepCopy } from "./kept-storage.js";

export function readJson(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// Gives back false when there was no room for it: what was there before stays,
// here and in the phone's copy. `spare` is how many characters of room must be
// left over, for whatever else is saved later.
const SPARE_KEY = "xpn.spare";
export function writeJson(key, value, spare = 0) {
  if (typeof window === "undefined") return true;
  let storage, text;
  let reserved = false;
  try {
    storage = window.localStorage;
    text = JSON.stringify(value);
    if (typeof text !== "string") return false;
    // Held while the value is written, then let go. (Not plain letters: some
    // browsers count those as half the size.)
    if (spare) {
      storage.setItem(SPARE_KEY, "’".repeat(spare));
      reserved = true;
    }
    storage.setItem(key, text);
  } catch {
    return false; // Private browsing / storage quota should not break UI state.
  } finally {
    if (reserved) {
      try {
        storage.removeItem(SPARE_KEY);
      } catch {
        // Best effort: a blocked storage provider must not mask the result.
      }
    }
  }
  keepCopy(key, text);
  return true;
}

// A value that React can read with useSyncExternalStore, and that any module
// can update. The app's shared state (player, sleep timer, toast, clock and
// everything saved on the device) is built on this.
export function createStore(initial) {
  let snapshot = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    // Listeners hear of a change only; setting the same value is no news.
    set(next) {
      const value = typeof next === "function" ? next(snapshot) : next;
      if (Object.is(value, snapshot)) return;
      snapshot = value;
      listeners.forEach((listener) => listener());
    },
  };
}

// A store kept in localStorage under `key`. `normalize` repairs whatever is
// read back, so a damaged or outdated value can never reach the UI. Changes
// made in another tab are picked up too.
export function createLocalStore(key, fallback, normalize = (value) => value) {
  const store = createStore(normalize(readJson(key, fallback)));
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.key === key) store.set(normalize(readJson(key, fallback)));
    });
  }
  return {
    ...store,
    // Taken for now even when it can't be saved; gives back false then, for a
    // change the listener should know won't last.
    set(next) {
      const value = normalize(typeof next === "function" ? next(store.getSnapshot()) : next);
      const saved = writeJson(key, value);
      store.set(value);
      return saved;
    },
    // The same, but a value there is no room for isn't taken, so nothing looks
    // saved that would be gone at the next launch. Gives back whether it was.
    keep(next, spare) {
      const value = normalize(next(store.getSnapshot()));
      if (!writeJson(key, value, spare)) return false;
      store.set(value);
      return true;
    },
  };
}

export function useLocalStore(store) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
