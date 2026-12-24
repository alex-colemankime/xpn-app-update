// Every word the player shows, in one pure module so the big button, the
// mini player, the status line and screen-reader labels never disagree.
// `station` is a STREAMS entry.

// Labels for the play control.
export function playbackText({ status, playing, station }) {
  if (status === "loading") {
    return {
      button: "Connecting…",
      badge: "Connecting",
      label: `Cancel connecting to ${station.label}`,
    };
  }
  if (status === "reconnecting") {
    return {
      button: "Reconnecting…",
      badge: "Reconnecting",
      label: `Stop reconnecting to ${station.label}`,
    };
  }
  if (playing) return { button: "Pause", badge: "Live", label: `Pause ${station.label}` };
  if (status === "error")
    return { button: "Try again", badge: "Offline", label: `Retry ${station.label}` };
  return { button: "Listen live", badge: "Paused", label: `Play ${station.label}` };
}

// The one line under the controls, or "" when the controls say it all.
// Playback problems come first, because they are what the listener can act
// on; song-info problems never stop the music.
export function statusLine({ status, station, playing }, playlist) {
  // By name: one station can be off while the others play.
  if (status === "error")
    return `${station.label} can’t be reached right now. Check your connection and try again.`;
  if (status === "blocked") return "Tap Listen live to start.";
  if (status === "reconnecting") return `Having trouble reaching ${station.label}. Trying again…`;
  if (!station.songFeed) return "";
  if (playlist.status === "unavailable")
    return playing || status === "loading"
      ? "Song info is unavailable right now. The music keeps playing."
      : "Song info is unavailable right now. You can still listen live.";
  return "";
}
