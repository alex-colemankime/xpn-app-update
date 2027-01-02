import { useEffect, useRef, useSyncExternalStore } from "react";
import { getSavedSongs, useFavoriteItems } from "../favorites.js";
import { easternToday } from "../concerts.js";
import { showToastWhenIdle } from "../toast.js";
import { nameList } from "../ui.jsx";
import {
  concertsByLikedArtists,
  showLikedConcerts,
  takeNewMatches,
  useConcertAlertSettings,
} from "../concert-alerts.js";

// Whether the app is in front. A calendar that arrives while it is in the
// background waits: recorded as announced then, its notice would time out
// unseen and never come back.
const watchVisibility = (listener) => {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
};
const isVisible = () => document.visibilityState !== "hidden";

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });

// Announces, in the app, a concert on the calendar by an artist the
// listener has saved a song by, once per concert (concert-alerts.js): when
// the calendar loads or refreshes, and when a newly saved song's artist
// already has a show coming. View opens Concerts showing only artists they
// like.
// `on`: the Concerts screen is in the app (features.js); with it switched
// off, nothing is announced, since View would lead nowhere.
export function useConcertAlerts({ concerts, source, more, partial }, onNavigate, on = true) {
  const { enabled } = useConcertAlertSettings();
  const songs = useFavoriteItems("songs");
  const visible = useSyncExternalStore(watchVisibility, isVisible, () => true);
  const latest = useRef(null);
  useEffect(() => {
    latest.current = {
      concerts,
      eligible: visible && on && enabled && source === "live" && !more && !partial,
      onNavigate,
    };
    if (!latest.current.eligible || !concerts.length || !songs.length) return;
    // Resolve only when the notice can actually appear. A song might be
    // removed or a concert might pass while another toast has the screen.
    const currentMatches = () => {
      const current = latest.current;
      if (!current?.eligible || !isVisible()) return null;
      const upcoming = current.concerts.filter((c) => c.date >= easternToday());
      return { upcoming, matches: concertsByLikedArtists(upcoming, getSavedSongs()) };
    };
    showToastWhenIdle(() => {
      const current = currentMatches();
      if (!current) return null;
      const { fresh, first } = takeNewMatches(
        current.matches,
        new Set(current.upcoming.map((c) => c.id)),
      );
      if (!fresh.length) return null;
      const action = {
        label: "View",
        onClick: () => {
          if (!currentMatches()?.matches.length) return;
          showLikedConcerts();
          latest.current.onNavigate("concerts");
        },
      };
      if (fresh.length === 1) {
        const [{ concert, artist }] = fresh;
        return {
          message: {
            title: concert.venue ? `${artist} at ${concert.venue}` : `${artist} in concert`,
            text: `${DAY.format(new Date(`${concert.date}T12:00:00`))} · an artist you like`,
            icon: "navConcerts",
          },
          action,
        };
      }
      const artists = [...new Set(fresh.map((m) => m.artist))];
      return {
        message: {
          title: first ? `${fresh.length} concerts coming up` : `${fresh.length} new concerts`,
          text: `By ${nameList(artists)}`,
          icon: "navConcerts",
        },
        action,
      };
    });
  }, [on, visible, enabled, source, more, partial, concerts, songs, onNavigate]);
}
