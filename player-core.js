// Live-stream playback, kept apart from React so it can be tested directly.
// player.js wires it to the real <audio> element and the media-session plugin.
//
// Status is one of:
//   "paused"        not playing, by the listener's choice
//   "loading"       connecting or buffering
//   "playing"       audio is flowing
//   "reconnecting"  the stream dropped; retrying on a backoff
//   "blocked"       the browser refused to start audio without a tap
//   "error"         retries are exhausted
//
// The key distinction is intent: `wantPlaying` records that the listener asked
// for audio. Drops, stalls and errors while that is true are retried; the
// same events after the listener paused are ignored.

import { promptCast as openCastPicker } from "./cast.js";

const noop = () => {};

// A volume percentage as an <audio> element's 0–1 level. Anything unreadable
// plays at the default 70%. Shared with the episode player.
export function volumeLevel(percent) {
  const value = Number(percent);
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value / 100 : 0.7));
}

export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000];
const STALL_TIMEOUT_MS = 15000;
// How long the station is waited for while the device has no connection at
// all (a tunnel, an elevator), before giving up.
export const OFFLINE_WAIT_MS = 10 * 60000;

export function createPlayer({
  createAudio,
  mediaSession,
  streams,
  initialStreamId,
  stationArtwork = [],
  // Other words for the lines under a song, when there are any (player.js).
  lines = () => null,
  resolveUrl = (src) => src,
  // False while something else (an archive episode) has the lock screen, so
  // song changes on the station don't overwrite what is shown there.
  isActive = () => true,
  retryDelays = RETRY_DELAYS_MS,
  stallTimeout = STALL_TIMEOUT_MS,
  // Whether the device has a connection at all (navigator.onLine). Without
  // one a try can only fail, so it isn't counted against the station.
  isOnline = () => true,
  offlineWait = OFFLINE_WAIT_MS,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  // The lock screen's skip buttons, which a live station has no use for
  // otherwise: called with 1 or -1 to play the next or previous station.
  stepStation = null,
}) {
  let audio = null;
  let stream = streams[initialStreamId];
  let track = null;
  let onPlaying = noop;
  let onStatus = noop;
  let wantPlaying = false;
  let request = 0;
  let attempt = 0;
  // Tries put off while the device had no connection (see retry).
  let offlineWaits = 0;
  let retryTimer = null;
  let stallTimer = null;
  // Whether audio is known to be playing: set by "playing", cleared by
  // "waiting" and by each new connection attempt.
  let flowing = false;
  let lastPlaying = false;

  const report = (playing, status) => {
    lastPlaying = playing;
    onPlaying(playing);
    onStatus(status);
    // While an episode has the lock screen, it shows the episode's state;
    // takeControls() puts the station's back when it returns.
    if (isActive())
      mediaSession.setPlaybackState({ playbackState: playing ? "playing" : "paused" });
  };

  // A new start: every try is ahead again.
  const startAfresh = () => {
    attempt = 0;
    offlineWaits = 0;
  };
  // Trying again after a drop, as opposed to connecting for the first time.
  const recovering = () => attempt > 0 || offlineWaits > 0;

  const clearTimers = () => {
    if (retryTimer !== null) clearTimer(retryTimer);
    if (stallTimer !== null) clearTimer(stallTimer);
    retryTimer = stallTimer = null;
  };

  // Removing the source stops a live stream from buffering in the background,
  // which saves listeners' mobile data.
  const detach = () => {
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  };

  // Browsers fire "stalled" and "waiting" during healthy playback too (Safari
  // especially), so the watchdog judges by whether audio actually advanced.
  const watchForStall = () => {
    // Repeated waiting/stalled events describe the same interruption.
    // They must not postpone its watchdog indefinitely.
    if (stallTimer !== null || retryTimer !== null) return;
    const mark = audio.currentTime || 0;
    stallTimer = setTimer(() => {
      stallTimer = null;
      if (!wantPlaying) return;
      if ((audio.currentTime || 0) > mark + 1) {
        // Audio advanced, but if a "waiting" since has not been followed by
        // "playing", the buffer ran dry after the mark: keep watching from
        // here rather than leaving the stream stalled with no watchdog.
        if (!flowing) watchForStall();
        return;
      }
      retry();
    }, stallTimeout);
  };

  function connect() {
    clearTimers();
    flowing = false;
    const current = ++request;
    onStatus(recovering() ? "reconnecting" : "loading");
    // Re-attach on every attempt so the listener rejoins "now" rather than
    // resuming a stale buffer. Retries alternate with the backup mount, so
    // one broken mount never keeps the station off the air.
    audio.src = attempt % 2 && stream.backupUrl ? stream.backupUrl : stream.url;
    watchForStall();
    audio.play().catch((error) => {
      if (current !== request) return; // superseded by a newer attempt
      if (error?.name === "NotAllowedError") {
        // Autoplay policy, not the network: retrying cannot help.
        wantPlaying = false;
        clearTimers();
        detach();
        report(false, "blocked");
        return;
      }
      retry();
    });
    updateMetadata();
  }

  function retry() {
    // Error and ended events may both arrive for one failed connection.
    // Spend one retry per attempt, not one per browser notification.
    if (!wantPlaying || retryTimer !== null) return;
    clearTimers();
    // With no connection at all, the station isn't what failed: the app
    // keeps looking at the slowest pace, without using up its tries, and
    // gives up only after `offlineWait`. Coming back online (resume) skips
    // the wait. It still tries meanwhile, in case the device is wrong about
    // being offline; a try without a connection fails at once and costs
    // nothing.
    const slowest = retryDelays[retryDelays.length - 1] ?? STALL_TIMEOUT_MS;
    const offline = !isOnline();
    const spent = offline
      ? offlineWaits >= Math.ceil(offlineWait / slowest)
      : attempt >= retryDelays.length;
    if (spent) {
      wantPlaying = false;
      startAfresh();
      detach();
      report(false, "error");
      return;
    }
    const delay = offline ? slowest : retryDelays[attempt++];
    if (offline) offlineWaits++;
    ++request; // invalidate the failed attempt's pending promise
    report(false, "reconnecting");
    retryTimer = setTimer(() => {
      retryTimer = null;
      if (wantPlaying) connect();
    }, delay);
  }

  function updateMetadata() {
    if (!isActive()) return;
    let artwork = stationArtwork.map((art) => {
      try {
        return { ...art, src: resolveUrl(art.src) };
      } catch {
        return art;
      }
    });
    if (track?.img) {
      try {
        artwork = [{ src: resolveUrl(track.img) }];
      } catch {
        /* keep the station art if the track art URL is unusable */
      }
    }
    mediaSession.setMetadata({
      title: track?.title || stream.label,
      artist: track?.artist || stream.tagline,
      // Under the song, the system shows "artist — album": the station,
      // which tells a radio listener more than the album would.
      album: track?.title ? stream.label : "",
      // On a car's screen, which has room for more (car.js, carLines).
      ...lines(track, stream),
      artwork,
    });
  }

  function init(setPlaying = noop, setStatus = noop) {
    onPlaying = setPlaying;
    onStatus = setStatus;
    if (audio) return audio;
    audio = createAudio();
    if (!audio) return null;
    audio.preload = "none"; // never buffer a live stream before play is tapped

    audio.addEventListener("playing", () => {
      if (!wantPlaying) {
        // Late, from a play the listener has since paused: nothing plays.
        if (audio.paused || !audio.getAttribute("src")) return;
        // Something outside the app started audio again: the phone, once
        // the call that paused it ended. That is the listener's radio back
        // on, so it is treated as play: live again, on a fresh connection,
        // instead of the minutes-old one the pause left behind (which would
        // run dry with nothing watching for it).
        play();
        return;
      }
      startAfresh();
      clearTimers();
      flowing = true;
      report(true, "playing");
    });
    audio.addEventListener("waiting", () => {
      if (!wantPlaying) return;
      flowing = false;
      onStatus(recovering() ? "reconnecting" : "loading");
      watchForStall();
    });
    audio.addEventListener("stalled", () => {
      if (wantPlaying) watchForStall();
    });
    audio.addEventListener("pause", () => {
      // Browsers deliver "pause" a moment after pause() is called, so this
      // judges by intent rather than by who called it: every pause the app
      // makes itself clears wantPlaying first. A "pause" that arrives after a
      // new attempt has already started (audio.paused is false again) is
      // stale. When a stream runs out, browsers fire "pause" then "ended";
      // that is a dropped connection, handled by the "ended" listener below.
      if (!wantPlaying || !audio.paused || audio.ended) return;
      // Something outside the app paused audio: a phone call, another app
      // taking the audio session, headphones unplugged. Respect it rather
      // than fighting the OS for playback.
      wantPlaying = false;
      clearTimers();
      report(false, "paused");
    });
    audio.addEventListener("error", () => {
      if (wantPlaying && audio.getAttribute("src")) retry();
    });
    audio.addEventListener("ended", () => {
      // A live stream only "ends" when the server drops the connection.
      if (wantPlaying) retry();
    });

    bindControls();
    updateMetadata();
    return audio;
  }

  // Lock screen, notification and headset buttons drive the same actions as
  // the on-screen button. Bound at start, and again when the station takes
  // the lock screen back from an archive episode (takeControls), which binds
  // its own (with seeking, which a live station has none of).
  function bindControls() {
    mediaSession.setActionHandler({ action: "play" }, () => play());
    mediaSession.setActionHandler({ action: "pause" }, () => pause());
    mediaSession.setActionHandler({ action: "stop" }, () => pause());
    for (const action of ["seekto", "seekbackward", "seekforward"]) {
      mediaSession.setActionHandler({ action }, null);
    }
    for (const [action, step] of [
      ["nexttrack", 1],
      ["previoustrack", -1],
    ]) {
      mediaSession.setActionHandler({ action }, stepStation && (() => stepStation(step)));
    }
  }

  // The lock screen back from an archive episode: the station's own
  // controls (no seeking), what it is playing, and no episode progress bar.
  function takeControls() {
    bindControls();
    mediaSession.setPositionState?.();
    updateMetadata();
    mediaSession.setPlaybackState({ playbackState: lastPlaying ? "playing" : "paused" });
  }

  function play() {
    if (!audio) init(onPlaying, onStatus);
    if (!audio || !stream?.url) return;
    wantPlaying = true;
    startAfresh();
    connect();
  }

  function pause() {
    wantPlaying = false;
    startAfresh();
    ++request;
    clearTimers();
    detach();
    report(false, "paused");
  }

  // Called when connectivity returns: skip the rest of the backoff. Tries
  // that failed for want of a connection don't count against the new one.
  function resume() {
    if (!wantPlaying || retryTimer === null) return;
    if (offlineWaits) attempt = 0;
    connect();
  }

  function setStream(id) {
    const next = streams[id];
    if (!next?.url) return false;
    if (next.id === stream.id) return true;
    stream = next;
    track = null;
    if (wantPlaying) {
      startAfresh();
      connect();
    } else {
      report(false, "paused");
      updateMetadata();
    }
    return true;
  }

  function setVolume(percent) {
    if (!audio) init(onPlaying, onStatus);
    if (audio) audio.volume = volumeLevel(percent);
  }

  function setMetadata(next) {
    track = next || null;
    updateMetadata();
  }

  // Playing on another device (cast.js): AirPlay or Google Cast.
  const promptCast = () => openCastPicker(audio);

  return {
    init,
    play,
    pause,
    resume,
    setStream,
    setVolume,
    setMetadata,
    takeControls,
    promptCast,
  };
}

// The station after (step 1) or before (step -1) `current` in `ids`, round.
export const nextStation = (ids, current, step) =>
  ids[(ids.indexOf(current) + step + ids.length) % ids.length];

// Sleep-timer fade: full volume until the last `fadeMs`, then a straight ramp
// to silence, so the stream never cuts off mid-phrase.
export const SLEEP_FADE_MS = 20000;
export function fadeLevel(remainingMs, fadeMs = SLEEP_FADE_MS) {
  if (remainingMs >= fadeMs) return 1;
  return Math.max(0, remainingMs / fadeMs);
}
