import { useEffect, useState } from "react";
import { SHOW_SAMPLES, UPDATES_URL } from "../config.js";
import { activeUpdates, isUpdatesFile, normalizeUpdates } from "../updates.js";
import { siteFetch } from "../net.js";
import { normalizeConfig, saveConfig } from "../remote-config.js";
import { applyStreamOverrides } from "../streams.js";
import { createLocalStore, readJson, useLocalStore, writeJson } from "../storage.js";
import { useNow } from "./useNow.js";
import { applySwitches } from "../features.js";

// Station updates (see updates.js): fetched at launch, whenever the app comes
// back to the front, and every ten minutes while it is open, which is how old
// its host's own copy can be. The last good file is kept, so a banner survives
// a moment offline.
const CACHE_KEY = "xpn.updates.cache";
const REFRESH_MS = 10 * 60000;

const dismissedStore = createLocalStore("xpn.updates.dismissed", [], (value) =>
  Array.isArray(value) ? value.filter((id) => typeof id === "string").slice(-50) : [],
);
export const dismissUpdate = (id) =>
  dismissedStore.set((ids) => (ids.includes(id) ? ids : [...ids, id]));

// A value with the same content as the last one is kept as the same object,
// so screens that receive it don't re-render and effects keyed on it don't
// re-run.
const sameContent = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const keepIfSame = (next) => (prev) => (sameContent(prev, next) ? prev : next);
function useSameContent(value) {
  const [kept, setKept] = useState(value);
  if (sameContent(kept, value)) return kept;
  setKept(value);
  return value;
}

async function loadUpdates(signal) {
  if (!UPDATES_URL) {
    if (!SHOW_SAMPLES) return [];
    const { SAMPLE_UPDATES } = await import("../samples.js");
    return normalizeUpdates(SAMPLE_UPDATES);
  }
  const response = await siteFetch(UPDATES_URL, signal);
  if (!response.ok) throw new Error(`Updates: HTTP ${response.status}`);
  const json = await response.json();
  if (signal.aborted) throw signal.reason;
  if (!isUpdatesFile(json)) throw new Error("Invalid station updates file");
  writeJson(CACHE_KEY, json);
  // The station's remote config rides along (remote-config.js).
  const config = normalizeConfig(json?.config);
  saveConfig(config);
  applyStreamOverrides(config.streams);
  applySwitches(config.off);
  return normalizeUpdates(json);
}

export function useStationUpdates() {
  const [posted, setPosted] = useState(() => {
    const cached = readJson(CACHE_KEY, null);
    return isUpdatesFile(cached) ? normalizeUpdates(cached) : null;
  });
  // Whether the first check has finished, so a link to the live video isn't
  // judged "over" before the app has looked.
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  };
  const dismissed = useLocalStore(dismissedStore);
  const now = useNow();

  useEffect(() => {
    let controller = null;
    const listening = new AbortController();
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      controller?.abort();
      const { signal } = (controller = new AbortController());
      loadUpdates(signal).then(
        (next) => {
          if (signal.aborted) return;
          setPosted(keepIfSame(next));
          setStatus("ready");
        },
        () => {
          // A later check that fails leaves what the first one found: the
          // updates were still looked at.
          if (!signal.aborted) setStatus((s) => (s === "ready" ? s : "failed"));
        },
      );
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh, { signal: listening.signal });
    window.addEventListener("online", refresh, { signal: listening.signal });
    return () => {
      controller?.abort();
      clearInterval(timer);
      listening.abort();
    };
  }, [attempt]);

  // Recomputed with the clock; kept as the same objects while their content
  // is unchanged. Compared on content as well as id, so a corrected banner
  // (same id, fixed text or link) replaces the old one without a restart.
  const active = activeUpdates(posted || [], now, dismissed);
  const banner = useSameContent(active.banner);
  const live = useSameContent(active.live || null);
  return {
    banner,
    live,
    liveDismissed: Boolean(live && dismissed.includes(live.id)),
    all: posted,
    now,
    loaded: status === "ready",
    failed: status === "failed",
    retry,
  };
}
