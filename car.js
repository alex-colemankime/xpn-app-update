// CarPlay and Android Auto (iOS and Android apps). The car offers what Listen
// does on a tablet: the three stations, the show on the air, the songs that
// just played, a heart for each, and past shows. The native side (ios/App/App,
// android/app/src/main; see README) draws them in the car's own templates and
// hands the listener's choices to the app here through a small plugin,
// "CarAudio", since the audio itself plays in the app. On CarPlay, what's
// playing comes from the lock screen's information, which the app already
// keeps current; Android Auto gets it from here.

import { Capacitor, registerPlugin } from "@capacitor/core";
import { STREAMS } from "./streams.js";
import { webUrl } from "./text.js";
import { SHOWS, untilLabel } from "./catalog.js";
import { episodesOf } from "./archive.js";
import { songId } from "./favorites.js";
import { playedAt } from "./nowplaying.js";
import { apMonths } from "./time.js";
import { SKIP_AHEAD_S, SKIP_BACK_S } from "./episode-core.js";

const CarAudio = registerPlugin("CarAudio");

// What a command from the car does. Pure, so it can be tested.
//   { action: "play", stationId }   that station, playing
//   { action: "play" }              whatever has the player bar, playing
//   { action: "pause" }             whatever has the player bar, paused
//   { action: "toggle" }            whatever has the player bar, played if
//                                   it was stopped, else paused (the home
//                                   screen widget's key, widget.js)
//   { action: "save", title, artist, img }   the widget's heart: that song
//                                   into Favorites (live.save)
//   { action: "next" | "previous" } another station, or on and back in an episode
//   { action: "heart", id }         a song in the car's list, saved or let go;
//                                   without an id, what is playing
//   { action: "follow", id }        a show, followed or let go
//   { action: "episode", id }       that past broadcast, playing
//   { action: "connected" | "disconnected" }   a CarPlay screen came or went
//   { action: "browse" }            the car is looking: past shows are read
// `live` is the station's actions ({ select, play, pause, getSnapshot }); `episode` the
// archive player's ({ current, play, pause }), whose `current()` is its state
// while an episode has the bar, else null; `library` is what the car's lists
// act on ({ heart, follow, playEpisode, load, connected }).
export function carCommand(event, { live, episode, library }) {
  const action = event?.action;
  if (action === "play" && event.stationId) {
    if (!STREAMS[event.stationId]) return;
    live.select(event.stationId);
    return live.play();
  }
  const current = episode?.current();
  const target = current ? episode : live;
  if (action === "toggle") {
    const snap = current || live.getSnapshot?.() || {};
    const on = current
      ? current.status === "playing" || current.status === "loading"
      : Boolean(snap.playing) || snap.status === "loading" || snap.status === "reconnecting";
    return on ? target.pause() : target.play();
  }
  // The home screen widget's heart: saves the song it showed (widget.js).
  if (action === "save") return live.save?.(event);
  if (action === "next" || action === "previous") {
    const on = action === "next";
    return current ? episode.skip(on ? SKIP_AHEAD_S : -SKIP_BACK_S) : live.step(on ? 1 : -1);
  }
  if (action === "heart") return library?.heart(event.id || "");
  if (action === "follow") return library?.follow(event.id);
  if (action === "episode") return library?.playEpisode(event.id);
  if (action === "browse") return library?.load();
  if (action === "connected" || action === "disconnected") {
    library?.connected(action === "connected");
    return action === "connected" ? library?.load() : undefined;
  }
  if (action === "pause") return target.pause();
  if (action === "play") return target.play();
}

// The two lines under a song in the car: the artist and album, then the show
// and its station ("World Cafe on WXPN"). `onAir` is WXPN's show (onAirAt), or
// null. Pure, so it can be tested.
export function carLines(track, station, onAir = null) {
  const album = track?.album;
  const named = album && album !== track.artist && album !== track.title;
  const show = station.id === "xpn" && onAir?.show.name;
  return {
    artist: track?.title
      ? [track.artist, named && album].filter(Boolean).join(" · ")
      : station.tagline,
    album: show ? `${show} on ${station.label}` : track?.title ? station.label : "",
  };
}

// What the car shows as playing: the episode while one has the bar (no
// station marked in the car's list), else the station, and the song when one
// is known. Pure, so it can be tested.
export function carNowPlaying({ streamId, playing, track }, episode = null, onAir = null) {
  if (episode?.episode) {
    const { episode: ep, status } = episode;
    return {
      stationId: "",
      playing: status === "playing" || status === "loading",
      title: ep.title || "WXPN",
      artist: ep.showName || "WXPN",
      album: "WXPN archive",
      artwork: carArt(ep.image),
    };
  }
  const station = STREAMS[streamId] || STREAMS.xpn;
  return {
    stationId: station.id,
    playing: Boolean(playing),
    title: track?.title || station.label,
    ...carLines(track, station, onAir),
    artwork: carArt(track?.img),
  };
}

// A picture native code can load itself: a web address, or one of the app's own
// files as its path in the build ("shows/worldcafe.jpg"). Else "", and the
// station's tile stands in.
const carArt = (src) => {
  const own = /^\/?((?:[\w-]+\/)+[\w-]+\.(?:jpe?g|png|webp))$/.exec(src || "");
  return webUrl(src) || own?.[1] || "";
};

// Some cars show no more than 12 rows in a list, three of them stations on the
// first screen; the rest is there for those that do.
const ROWS = 12;

const episodeRow = (episode, title, detail) => ({
  id: episode.id,
  title,
  detail: detail.filter(Boolean).join(" · "),
  artwork: carArt(episode.image) || carArt(SHOWS[episode.show]?.img),
});

// The car's lists, and the state of its keys. Pure, so it can be tested.
//   onAir     under WXPN's name ("World Cafe · until 4pm"), or ""
//   canSave, saved   the heart: whether what is playing can be saved, and is
//   recentTitle, recent   the songs before this one, newest first:
//             { id, title, detail, artwork, saved } each
//   show      WXPN's show on the air: { id, name, artwork, followed }, or null
//   showEpisodes, episodes   its past broadcasts, and every show's:
//             { id, title, detail, artwork } each
export function carScreens({
  songs,
  episode = null,
  onAir = null,
  episodes = [],
  isSaved = () => false,
}) {
  const station = STREAMS[songs.streamId] || STREAMS.xpn;
  // The show belongs to what is heard: not while another station plays.
  const show = !episode?.episode && station.id === "xpn" ? onAir?.show : null;
  const current = episode?.episode || songs.live;
  const seen = new Set();
  const recent = (songs.live ? songs.tracks.slice(1) : songs.tracks)
    // A song played twice is one row: its heart is one heart.
    .filter((t) => songId(t) && !seen.has(songId(t)) && seen.add(songId(t)))
    .slice(0, ROWS);
  return {
    onAir: onAir ? `${onAir.show.name} · ${untilLabel(onAir)}` : "",
    canSave: Boolean(current),
    saved: Boolean(current && isSaved(episode?.episode ? "episodes" : "songs", current)),
    recentTitle: recent.length ? `Recently played on ${station.label}` : "",
    recent: recent.map((t) => ({
      id: songId(t),
      title: t.title,
      detail: [t.artist, playedAt(t)].filter(Boolean).join(" · "),
      artwork: carArt(t.img),
      saved: Boolean(isSaved("songs", t)),
    })),
    show: show
      ? {
          id: show.id,
          name: show.name,
          artwork: carArt(show.img),
          followed: Boolean(isSaved("shows", show)),
        }
      : null,
    showEpisodes: show
      ? episodesOf({ episodes }, show.id)
          .slice(0, ROWS)
          .map((e) => episodeRow(e, apMonths(e.title), [e.feature]))
      : [],
    episodes: episodes
      .slice(0, ROWS)
      .map((e) =>
        episodeRow(e, e.showName || SHOWS[e.show]?.name || "WXPN", [apMonths(e.title), e.feature]),
      ),
  };
}

// At launch (phone apps only). `live` and `episode` are the two players'
// actions (as for carCommand), each with `subscribe`; the car follows them.
// `library` adds what its lists show: `songs()`, `episodes()`, `onAir()`,
// `isSaved(type, item)`, `setLines(lines)` and `subscribe`.
export function startCarAudio({ live, episode, library }) {
  if (!Capacitor.isNativePlatform()) return;
  let last = "";
  let lastScreens = "";
  let lastLines = "";
  let connected = false;
  const report = () => {
    const onAir = library.onAir();
    const now = carNowPlaying(live.getSnapshot(), episode.current(), onAir);
    const key = JSON.stringify(now);
    if (key !== last) {
      last = key;
      CarAudio.setNowPlaying(now).catch(() => {});
    }
    const screens = carScreens({
      songs: library.songs(),
      episode: episode.current(),
      onAir,
      episodes: library.episodes(),
      isSaved: library.isSaved,
    });
    const screensKey = JSON.stringify(screens);
    if (screensKey !== lastScreens) {
      lastScreens = screensKey;
      CarAudio.setScreens(screens).catch(() => {});
    }
    // CarPlay takes its words from the lock screen's: said again when the show
    // changes, as nothing else may.
    const lines = connected ? `on ${onAir?.show.id || ""}` : "";
    if (lines !== lastLines) {
      lastLines = lines;
      library.setLines(connected ? (song, station) => carLines(song, station, onAir) : null);
    }
  };
  const actions = {
    ...library,
    connected(on) {
      connected = on;
      report();
    },
  };
  CarAudio.addListener("command", (event) =>
    carCommand(event, { live, episode, library: actions }),
  ).catch(
    () => {}, // a build without the native side: nothing to do
  );
  live.subscribe(report);
  episode.subscribe(report);
  library.subscribe(report);
  // The show changes on the hour without anything else changing.
  setInterval(report, 60000);
  report();
}
