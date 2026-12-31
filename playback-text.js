// Every word the player shows, in one pure module so the big button, the
// mini player, the status line and screen-reader labels never disagree.
// `station` is a STREAMS entry.

// Labels for the play control. `hint` follows the button's words for a screen
// reader, where they don't say what pressing it does; else the station's name.
export function playbackText({ status, playing, station }) {
  if (status === "loading") {
    return {
      button: "Tuning in…",
      hint: `cancel tuning in to ${station.label}`,
      badge: "Tuning in",
      label: `Cancel tuning in to ${station.label}`,
    };
  }
  if (status === "reconnecting") {
    return {
      button: "Tuning in…",
      hint: `stop reconnecting to ${station.label}`,
      badge: "Reconnecting",
      label: `Stop reconnecting to ${station.label}`,
    };
  }
  if (playing) return { button: "Pause", badge: "Live", label: `Pause ${station.label}` };
  if (status === "error")
    // Not "offline": the phone may well have a connection.
    return {
      button: "Try again",
      badge: `${station.label} unavailable`,
      label: `Retry ${station.label}`,
    };
  if (status === "blocked")
    return { button: "Listen live", badge: "Tap to play", label: `Play ${station.label}` };
  return { button: "Listen live", badge: "Paused", label: `Play ${station.label}` };
}

// The one line under the controls, or "" when the controls say it all.
// Playback problems come first, because they are what the listener can act
// on; song-info problems never stop the music. Without a playlist, playback's
// alone (Listen has the other over its keys: songInfoLine).
export function statusLine(player, playlist) {
  const { status, station } = player;
  // By name: one station can be off while the others play.
  if (status === "error")
    return `${station.label} can’t be reached right now. Please try again in a few minutes.`;
  if (status === "blocked") return "Tap Listen live to start.";
  if (status === "reconnecting") return `Having trouble reaching ${station.label}. Trying again…`;
  return playlist ? songInfoLine(player, playlist) : "";
}

// That the song isn't known, and that the radio goes on without it. It says the
// music is playing only once it is.
export function songInfoLine({ status, station, playing }, playlist) {
  if (station.songFeed && playlist.status === "unavailable")
    return playing && status === "playing"
      ? "Song info is unavailable right now. The music keeps playing."
      : "Song info is unavailable right now. You can still listen live.";
  return "";
}
