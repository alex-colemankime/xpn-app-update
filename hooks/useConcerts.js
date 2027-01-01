import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { subscribeClock } from "./useNow.js";
import {
  CONCERTS_FRESH_MS,
  easternToday,
  fetchConcertResult,
  worseThanShown,
  saveCalendar,
  savedCalendar,
} from "../concerts.js";

// Only rerender the lists when the station date changes.
export const useConcertDay = () => useSyncExternalStore(subscribeClock, easternToday);

// Listings older than this are fetched again, quietly, at launch and when
// the app returns to the front: in the phone apps a session can last days.
const STALE_MS = CONCERTS_FRESH_MS;

// The calendar kept from the last whole read (concerts.js), as a result.
function keptResult() {
  const saved = savedCalendar();
  return (
    saved && {
      concerts: saved.concerts,
      source: "live",
      partial: false,
      through: saved.through,
      attempt: 0,
      at: saved.at,
    }
  );
}

// Concert listings: the list kept on the device at once, read from the
// calendar when there is none or it has gone stale, again on retry (showing
// "loading"), and refreshed in place when stale or pulled down (keeping the
// list on screen meanwhile; if that read fails, the list says it may be out
// of date). Only one load runs at a time, however often the app comes to
// the front.
// A whole read is a year of listings, so nothing is read until something
// needs it (`wanted`: the Concerts screen, a concert's link, an alert to
// check), and the soonest concerts show while the rest are read (`more`).
// `available` false (the build has no Concerts tab, or the station switched
// it off) loads nothing, and switching off stops a load under way.
export function useConcerts(available, wanted) {
  const [asked, setAsked] = useState(wanted);
  if (wanted && !asked) setAsked(true);
  const enabled = available && asked;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(keptResult);
  const loadedAt = useRef(result?.at || 0);
  const last = useRef(result);
  const reload = useRef(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let pending = null;
    const load = (quiet) => {
      if (pending) return pending;
      const showFirst = (concerts) => {
        if (!controller.signal.aborted)
          setResult({ concerts, source: "live", more: true, attempt });
      };
      pending = fetchConcertResult(controller.signal, undefined, quiet ? null : showFirst)
        .then((data) => {
          if (controller.signal.aborted) return;
          // A refresh never replaces a good list with a failure, a complete
          // one with a partial one, or any with a "not found" that emptied it
          // (more likely a site fault than a year with no concerts). After a
          // failure the list says it may be out of date. A retry that fails
          // keeps the list it was asked to complete, too.
          const had = last.current?.source === "live" && last.current.concerts?.length > 0;
          const worse = worseThanShown(data, last.current);
          if (worse && quiet) {
            setResult((shown) => (shown && !shown.stale ? { ...shown, stale: true } : shown));
            return;
          }
          if (worse && had) {
            setResult({ ...last.current, more: false, stale: true, attempt });
            return;
          }
          last.current = data;
          loadedAt.current = Date.now();
          if (data.source === "live" && !data.partial) saveCalendar(data, loadedAt.current);
          setResult({ ...data, attempt });
        })
        .finally(() => {
          pending = null;
        });
      return pending;
    };
    reload.current = () => load(true);
    // A list already here (kept from an earlier launch, or read before the
    // tab was switched off and on) stays; it is read again, quietly, only
    // once it is stale. A retry always reads.
    const have = attempt === 0 && last.current?.source === "live";
    if (!have) load(false);
    else if (Date.now() - loadedAt.current > STALE_MS) load(true);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - loadedAt.current > STALE_MS)
        load(true);
    };
    document.addEventListener("visibilitychange", onVisible, { signal: controller.signal });
    // An app left open in front for days is refreshed too.
    const staleCheck = setInterval(onVisible, 3600000);
    controller.signal.addEventListener("abort", () => clearInterval(staleCheck));
    return () => controller.abort();
  }, [attempt, enabled]);
  const loaded = result?.attempt === attempt;
  return {
    concerts: result?.concerts || [],
    source: loaded ? result.source : "loading",
    // Only the soonest concerts are here so far.
    more: loaded && Boolean(result.more),
    partial: loaded && Boolean(result.partial),
    // The calendar couldn't be read again, so the list may be out of date.
    stale: loaded && Boolean(result.stale),
    through: (loaded && result.through) || "",
    retry: () => setAttempt((n) => n + 1),
    // Quietly, keeping the list on screen (a pull down on Concerts).
    refresh: () => reload.current?.() || Promise.resolve(),
  };
}
