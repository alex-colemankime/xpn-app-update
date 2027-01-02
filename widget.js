// The home screen widget (iOS and Android apps): a block with the stream
// you're listening to, the song's artwork, title and artist, the show on
// the air, and play or pause. The app keeps it current through a small
// plugin, "HomeWidget" (ios/App/App/HomeWidgetPlugin.swift,
// android/app/src/main/java/org/xpn/wxpn/HomeWidgetPlugin.kt), which stores
// what's playing where the widget can read it and asks the system to redraw
// it. The widget's play key opens the app and plays or pauses, as a car's
// play key does (car.js, "toggle"), and a tap on a stream's name in its top
// row opens the app playing that stream (car.js, "play" with a station).

import { Capacitor, registerPlugin } from "@capacitor/core";
import { STREAMS } from "./streams.js";
import { webUrl } from "./text.js";
import { artTint } from "./art-tint.js";
import { songId } from "./favorites.js";

const HomeWidget = registerPlugin("HomeWidget");

// What the widget shows. Pure, so it can be tested.
//   stationId the stream playing, marked in the widget's row of streams
//             (WXPN, XPN2, Homegrown; a tap on one plays it), or "" while an
//             archived episode has the player
//   station   its name (WXPN, XPN2, Homegrown), or the episode's show
//   title, artist, artwork   the song when one is known, else the station
//   show      the show on the air (WXPN's schedule only), else ""
//   playing   whether the player is playing (or about to)
//   canSave   whether there's a song to heart (the live station's, known)
//   saved     whether it's in Favorites (`isSaved(track)`)
export function widgetNowPlaying(
  { streamId, playing, track },
  episode = null,
  onAir = "",
  isSaved = () => false,
) {
  if (episode?.episode) {
    const { episode: ep, status } = episode;
    return {
      stationId: "",
      station: ep.showName || "WXPN",
      title: ep.title || "WXPN",
      artist: ep.showName || "",
      show: "",
      // Native code fetches the art itself: only a web address will do (the
      // app's own show art isn't one; the station tile stands in).
      artwork: webUrl(ep.image),
      playing: status === "playing" || status === "loading",
      canSave: false,
      saved: false,
    };
  }
  const station = STREAMS[streamId] || STREAMS.xpn;
  const song = Boolean(track?.title);
  return {
    stationId: station.id,
    station: station.label,
    title: song ? track.title : station.label,
    artist: song ? track.artist || "" : station.tagline,
    show: station.id === "xpn" ? onAir : "",
    artwork: song ? webUrl(track.img) : "",
    playing: Boolean(playing),
    canSave: song,
    saved: song && Boolean(isSaved(track)),
  };
}

// The song a heart in the widget saves: the one the widget showed (its title,
// artist and artwork came with the tap), with all the app knows of it when
// it's still the one on the air. Null without a title.
export function songToSave({ title, artist, img } = {}, liveSong = null) {
  if (!title) return null;
  const shown = { title, artist: artist || "", img: img || "" };
  return liveSong && songId(liveSong) === songId(shown) ? liveSong : shown;
}

// The song's colors for the widget, from its artwork's tint (art-tint.js):
// the wash for each theme ("" where the art gives none: the widget keeps its
// own). The iPhone widget takes the dark one under white words; Android's
// card, the theme's.
export function widgetColors(tint) {
  return { washLight: tint?.wash?.light || "", washDark: tint?.wash?.dark || "" };
}

// The iPhone widget goes back to the station's name 15 minutes after the app
// last spoke to it (WXPNWidget.swift), since a closed app can't say that it
// stopped. So while something plays, it's told again well before that.
const REPEAT_MS = 10 * 60000;

// At launch (phone apps only), with the same players as the car
// (startCarAudio) and `showOnAir()`, the name of WXPN's show on the air.
// The show changes on the hour without anything else changing, so what the
// widget shows is looked at again each minute too; it's only sent on when
// it differs.
const TINT_WAIT_MS = 4000;

export function startHomeWidget({ live, episode, showOnAir, favorites }) {
  if (!Capacitor.isNativePlatform()) return;
  let last = "";
  let sentAt = 0;
  let asked = 0;
  const report = async () => {
    const now = widgetNowPlaying(
      live.getSnapshot(),
      episode.current(),
      showOnAir(),
      favorites.isSaved,
    );
    const key = JSON.stringify(now);
    const due = now.playing && Date.now() - sentAt >= REPEAT_MS;
    if (key === last && !due) return;
    last = key;
    sentAt = Date.now();
    const turn = ++asked;
    // The artwork's colors: read once per picture (art-tint.js caches them).
    // A picture slow to load doesn't hold the widget back: after a few
    // seconds it's updated in the station's own colors.
    const tint = now.artwork
      ? await Promise.race([
          artTint(now.artwork).catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), TINT_WAIT_MS)),
        ])
      : null;
    if (turn !== asked) return; // a later song is already on its way
    HomeWidget.update({ ...now, ...widgetColors(tint) }).catch(() => {}); // a build without the widget: nothing to do
  };
  live.subscribe(report);
  episode.subscribe(report);
  favorites.subscribe(report);
  setInterval(report, 60000);
  report();
}
