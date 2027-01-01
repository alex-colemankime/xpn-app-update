// Wires the playback core to the real <audio> element and to lock-screen
// controls via @capgo/capacitor-media-session, which gives one code path:
//   - iOS (Capacitor): lock screen / Control Center controls and metadata
//   - Android (Capacitor): media notification plus a foreground service, so
//     Android does not kill audio when the app is backgrounded
//   - Web/PWA: a thin wrapper over the standard Media Session API
//
// Background audio on iOS also relies on two native settings in ios/:
//   1. UIBackgroundModes: audio in Info.plist
//   2. AVAudioSession category .playback in AppDelegate

import { Capacitor, registerPlugin } from "@capacitor/core";
import { MediaSession as NativeMediaSession } from "@capgo/capacitor-media-session";
import { STATION_ART } from "./assets.js";
import { createPlayer, fadeLevel, nextStation } from "./player-core.js";
import { createLocalStore, createStore } from "./storage.js";
import { STREAMS } from "./streams.js";
import { tap } from "./haptics.js";
import { track } from "./analytics.js";
import { createPhoneControls } from "./media-keys.js";
import { NATIVE_CAST, followOutput } from "./cast.js";
import { showToast } from "./toast.js";

// A media-controls failure should degrade silently (no lock-screen metadata),
// never break audio or the app.
const callMediaSession = (method, ...args) => {
  try {
    NativeMediaSession[method]?.(...args)?.catch?.(() => {});
  } catch {
    /* unsupported platform */
  }
};

// The iPhone has two of them to tell (media-keys.js); elsewhere it is the plugin.
const session =
  Capacitor.getPlatform() === "ios"
    ? createPhoneControls({
        call: callMediaSession,
        session: navigator.mediaSession,
        Metadata: window.MediaMetadata,
      })
    : {
        setMetadata: (metadata) => callMediaSession("setMetadata", metadata),
        setPlaybackState: (state) => callMediaSession("setPlaybackState", state),
        setPositionState: (state, none) => callMediaSession("setPositionState", state || none),
        setActionHandler: (options, handler) =>
          callMediaSession("setActionHandler", options, handler),
      };

// The phone apps' lock screens load artwork themselves, outside the web
// view, so they can't reach the app's own files (the station logo, show
// art). Those go as data: URLs, read once each.
const NATIVE = Capacitor.isNativePlatform();
const artCache = new Map();

// Remote art loads as it is; the app's own (capacitor://localhost on iOS,
// https://localhost on Android) can't be reached from outside the web view.
// An address that can't be read is treated as the app's own.
function isOwnFile(src) {
  try {
    return new URL(src, window.location.href).origin === window.location.origin;
  } catch {
    return true;
  }
}

async function readAsDataUrl(src) {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`Artwork: HTTP ${response.status}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function loadableArt(src) {
  if (!NATIVE || (/^https:/i.test(src) && !isOwnFile(src))) return Promise.resolve(src);
  if (!artCache.has(src)) {
    artCache.set(
      src,
      readAsDataUrl(src).catch(() => {
        // Not kept, so the next song with this artwork tries again.
        artCache.delete(src);
        return null;
      }),
    );
  }
  return artCache.get(src);
}
// The song on a phone's lock screen, its artwork first made loadable there.
// The newest call wins, even if an older one's artwork loads later.
let metadataCalls = 0;
async function setNativeMetadata(metadata) {
  const call = ++metadataCalls;
  const artwork = await Promise.all(
    (metadata.artwork || []).map(async (art) => {
      const src = await loadableArt(art.src);
      return src ? { ...art, src } : null;
    }),
  );
  if (call !== metadataCalls) return;
  session.setMetadata({ ...metadata, artwork: artwork.filter(Boolean) });
}

// Told to forget the position, the web clears its progress bar; the phone
// apps keep their last values unless given new ones.
const NO_POSITION = NATIVE ? { duration: 0, position: 0, playbackRate: 1 } : undefined;

// The lock-screen controls, shared with the episode player.
export const mediaControls = {
  setMetadata: NATIVE ? setNativeMetadata : session.setMetadata,
  setPlaybackState: (state) => session.setPlaybackState(state),
  setPositionState: (state) => session.setPositionState(state, NO_POSITION),
  setActionHandler: (options, handler) => session.setActionHandler(options, handler),
};

// Which player has the lock screen and the player bar: the station ("live")
// or an archive episode (episode-player.js). Whichever started last.
const focusStore = createStore("live");
export const subscribeFocus = focusStore.subscribe;
export const getFocus = focusStore.getSnapshot;
export const setAudioFocus = (source) => focusStore.set(source);

// What stands under the song while CarPlay is connected, whose Now Playing takes
// its words from the lock screen's: a function of the song and the station
// (car.js, carLines), or null for the usual ones.
let carLines = null;

const player = createPlayer({
  createAudio: () => (typeof Audio === "undefined" ? null : followOutput(new Audio())),
  mediaSession: mediaControls,
  isActive: () => focusStore.getSnapshot() === "live",
  streams: STREAMS,
  initialStreamId: "xpn",
  stationArtwork: [{ src: STATION_ART, sizes: "512x512", type: "image/jpeg" }],
  resolveUrl: (src) => new URL(src, window.location.href).href,
  // With no connection at all, the station is waited for (player-core.js).
  isOnline: () => typeof navigator === "undefined" || navigator.onLine !== false,
  stepStation: (step) => stepStation(step),
  lines: (song, station) => carLines?.(song, station),
});

// React reads playback state through useSyncExternalStore (hooks/usePlayer.js),
// so the player stays the single source of truth instead of being mirrored
// into component state.
const playerStore = createStore({
  status: "paused",
  playing: false,
  streamId: "xpn",
  track: null,
  // On a Cast device, whose volume the app can't set.
  casting: false,
  // Its name, as its owner gave it.
  castDevice: "",
});
const update = (patch) => playerStore.set((current) => ({ ...current, ...patch }));
export const subscribePlayer = playerStore.subscribe;
export const getPlayerSnapshot = playerStore.getSnapshot;

// Volume is remembered across launches under the original key.
const volumeStore = createLocalStore("xpn.volume", 70, (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 70;
});
export const subscribeVolume = volumeStore.subscribe;
export const getVolume = volumeStore.getSnapshot;

// iOS sets volume only with the device's buttons, so the app offers no
// volume slider there.
export const VOLUME_SETTABLE = Capacitor.getPlatform() !== "ios";

// The alarm plays at its own volume without touching the listener's saved
// one, which comes back as soon as playback stops.
let temporaryVolume = false;
// The level playing now: the saved volume, or the alarm's.
let playingLevel = volumeStore.getSnapshot();
// How much of it is heard: less than 1 only in a sleep timer's last seconds.
let fade = 1;
const applyVolume = () => player.setVolume(Math.round(playingLevel * fade));

export function setVolume(percent) {
  temporaryVolume = false;
  volumeStore.set(percent);
  playingLevel = volumeStore.getSnapshot();
  applyVolume();
}

export function setTemporaryVolume(percent) {
  temporaryVolume = true;
  playingLevel = percent;
  applyVolume();
}
const AUDIBLE = ["loading", "reconnecting", "playing"];

if (typeof window !== "undefined") {
  // When an episode gives up the lock screen (closed, or the station played
  // again), the station's controls and song info go back on it.
  subscribeFocus(() => {
    if (focusStore.getSnapshot() === "live") player.takeControls();
  });
  // No network is used until play: the element is created with preload=none.
  player.init(
    // While casting, the Cast device's state is the player's (below).
    (playing) => castingTo || update({ playing }),
    (status) => {
      if (castingTo) return;
      update({ status });
      if (temporaryVolume && !AUDIBLE.includes(status)) {
        temporaryVolume = false;
        playingLevel = volumeStore.getSnapshot();
        applyVolume();
      }
    },
  );
  applyVolume();
  // Coming back online skips the rest of a reconnect backoff.
  window.addEventListener("online", () => player.resume());
}

// Google Cast in the Android app (CastPlugin.kt): while a Cast device is
// connected it plays the station, and play, pause and a change of station
// go to it. The TV shows the station, not each song: the default receiver
// can only change what it shows by reloading the stream.
const Cast = registerPlugin("Cast");
let castingTo = ""; // the device's name, while casting
let castLoaded = ""; // the station it's playing
function castStation() {
  const stream = STREAMS[getPlayerSnapshot().streamId];
  if (castLoaded === stream.id && stationIsOn()) return;
  castLoaded = stream.id;
  update({ status: "loading" });
  Cast.load({ url: stream.url, title: stream.label, subtitle: stream.tagline }).catch(() => {
    castLoaded = "";
    update({ playing: false, status: "error" });
  });
}
if (NATIVE_CAST && typeof window !== "undefined") {
  Cast.addListener("session", ({ connected, resumed, failed, device }) => {
    const wasCasting = castingTo;
    castingTo = connected ? device || "your TV" : "";
    castLoaded = "";
    update({ casting: Boolean(connected), castDevice: castingTo });
    if (connected) {
      // Choosing a device means listening there: the phone goes quiet.
      player.pause();
      focusStore.set("live");
      // One that was on already is left as it is, and says how that is (below).
      if (resumed) return;
      castStation();
      showToast(`Playing on ${castingTo}`);
    } else if (failed) {
      // The phone carries on as it was.
      showToast("Couldn’t connect to that device. Please try again.");
    } else if (wasCasting) update({ playing: false, status: "paused" });
  }).catch(() => {});
  Cast.addListener("status", ({ playing }) => {
    if (!castingTo) return;
    if (!playing) castLoaded = "";
    update({ playing, status: playing ? "playing" : "paused" });
  }).catch(() => {});
}

// Playing the station takes the lock screen and the bar back from an episode
// (which pauses itself; see episode-player.js).
export function playStream() {
  const wasOn = stationIsOn();
  focusStore.set("live");
  if (castingTo) castStation();
  else player.play();
  if (!wasOn) trackStation();
}
const trackStation = () => track("play_station", { station: getPlayerSnapshot().streamId });
export function pauseStream() {
  if (!castingTo) return player.pause();
  castLoaded = "";
  Cast.pause().catch(() => {});
}
// The song on the air, whole (album and all), for a heart from the widget.
let liveSong = null;
export const getLiveSong = () => liveSong;
// The same song for the lock screen and (via the store) the car.
export function setMetadata(song) {
  liveSong = song || null;
  player.setMetadata(song);
  update({
    track: song
      ? {
          title: song.title || "",
          artist: song.artist || "",
          album: song.album || "",
          img: song.img || "",
        }
      : null,
  });
}
// Called again when what they say would change.
export function setCarLines(lines) {
  carLines = lines;
  player.setMetadata(liveSong);
}
// The next station (1) or the one before (-1), playing.
export const stepStation = (step) =>
  playStation(nextStation(Object.keys(STREAMS), getPlayerSnapshot().streamId, step));

// The Cast devices around, for the app's own list (components/OutputSheet.jsx):
// { id, name, tv } each, or null until the phone has begun to look.
const routesStore = createStore(null);
export const subscribeCastRoutes = routesStore.subscribe;
export const getCastRoutes = routesStore.getSnapshot;
// Looks for them until the function it gives back is called: looking takes
// battery. Rejects where the phone can't (no Google Play services).
// Looking is shared: a sheet closed and opened again quickly starts a second
// look before the first has stopped, so the phone stops looking, and the
// list empties, only when the last one stops.
let lookers = 0;
export async function findCastRoutes() {
  const listener = await Cast.addListener("routes", ({ routes }) => routesStore.set(routes));
  lookers++;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    listener.remove();
    if (--lookers > 0) return;
    routesStore.set(null);
    Cast.stopRoutes().catch(() => {});
  };
  try {
    await Cast.findRoutes();
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
export const castTo = (id) => Cast.selectRoute({ id });
// Back to the phone, which is quiet until play is pressed.
export const stopCasting = () => Cast.disconnect();

export const promptCast = NATIVE_CAST ? () => Cast.prompt() : player.promptCast;

export function selectStream(id) {
  const change = id !== getPlayerSnapshot().streamId;
  if (change) tap("selection");
  if (!player.setStream(id)) return false;
  update({ streamId: id });
  if (castingTo && stationIsOn()) castStation();
  if (change && stationIsOn()) trackStation();
  return true;
}

// A station, playing (a reminder's tap, a show's "Listen live", the alarm, the
// car). One that is on already, or connecting, is left as it is: a change of
// station has started the new one, and a second start would cut it off. While
// it waits to try again, it tries at once.
export function playStation(id) {
  if (!selectStream(id)) return;
  const { playing, status } = getPlayerSnapshot();
  const under = !castingTo && status !== "reconnecting" && (playing || status === "loading");
  if (under) focusStore.set("live");
  else playStream();
}

// Is the listener waiting on audio (connecting, buffering or retrying)?
export const isConnecting = (status) => status === "loading" || status === "reconnecting";

// Whether the station is on: playing, or on its way (the button shows Pause).
export function stationIsOn() {
  const { playing, status } = getPlayerSnapshot();
  return playing || isConnecting(status);
}

export function togglePlayback() {
  tap();
  if (stationIsOn()) {
    pauseStream();
    return;
  }
  playStream();
  // Pressing play is a good moment to refresh the song info.
  window.dispatchEvent(new Event("wxpn:refresh-playlist"));
}

// Sleep timer. Playback fades out over the last 20 seconds, from the level
// playing (the alarm's, if it's on), and then pauses; the saved volume comes
// back on its own once playback stops (see setTemporaryVolume). Stopping
// playback any other way cancels the timer.
const sleepStore = createStore(null); // when playback will stop (epoch ms)
let sleepTick = null;
export const subscribeSleep = sleepStore.subscribe;
export const getSleepEndsAt = sleepStore.getSnapshot;

// Stops the timer's clock. A timer stopped mid-fade brings back the whole
// level: harmless when paused, and needed if the stream is reconnecting (it
// would resume faded) or a new timer replaces it.
function stopSleepTick() {
  clearInterval(sleepTick);
  sleepTick = null;
  if (fade === 1) return;
  fade = 1;
  applyVolume();
}

export function cancelSleepTimer() {
  if (sleepStore.getSnapshot() === null) return;
  stopSleepTick();
  sleepStore.set(null);
}

// Stop playback at a moment (epoch ms), such as the end of the current show.
export function sleepUntil(endsAt) {
  stopSleepTick();
  sleepStore.set(endsAt);
  sleepTick = setInterval(() => {
    const remaining = endsAt - Date.now();
    if (remaining <= 0) {
      pauseStream(); // pause first, so restoring the volume is silent
      cancelSleepTimer();
      return;
    }
    // Of the level as it is now: muted or turned down meanwhile, it stays so.
    const level = fadeLevel(remaining);
    if (level === fade) return;
    fade = level;
    applyVolume();
  }, 1000);
}

export const startSleepTimer = (minutes) => sleepUntil(Date.now() + minutes * 60000);

// A timer only makes sense while there is audio to stop.
subscribePlayer(() => {
  const { status } = getPlayerSnapshot();
  if (getSleepEndsAt() !== null && ["paused", "error", "blocked"].includes(status)) {
    cancelSleepTimer();
  }
});
