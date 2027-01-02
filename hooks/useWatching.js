import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { Capacitor } from "@capacitor/core";
import { pauseStream, playStream, stationIsOn, subscribePlayer } from "../player.js";
import {
  episodeIsOn,
  getEpisodeState,
  pauseEpisode,
  resumeEpisode,
  subscribeEpisode,
} from "../episode-player.js";
import { isOffline } from "./useOffline.js";
import { openPage } from "../links.js";
import { showToast } from "../toast.js";
import { youTubeEmbed } from "../updates.js";
import {
  hasNativeYouTubePlayer,
  openNativeYouTubeVideo,
  openNativeYouTubePlaylist,
  youTubePlaylistUrl,
  validYouTubePlaylistId,
  youTubeVideoId,
  youTubeWatchUrl,
  validYouTubeId,
} from "../youtube-player.js";
import { track } from "../analytics.js";

// The radio or an archive episode, paused for a video and offered back. Videos
// can open over one another (a story's video, then the watch page): the
// audio that the first paused is offered back once the last has closed.
let radioWasOn = false;
let episodeWasOn = false;
let videosOpen = 0;
const episodeOn = () => episodeIsOn(getEpisodeState());
function pauseForVideo() {
  videosOpen += 1;
  if (stationIsOn()) {
    radioWasOn = true;
    pauseStream();
  }
  if (episodeOn()) {
    episodeWasOn = true;
    pauseEpisode();
  }
}
function offerAudioBack() {
  videosOpen = Math.max(0, videosOpen - 1);
  // Started again already, from the bar under a story.
  if (stationIsOn() || episodeOn()) radioWasOn = episodeWasOn = false;
  if (videosOpen > 0) return;
  if (radioWasOn)
    showToast("The radio paused for the video.", { label: "Resume", onClick: playStream });
  else if (episodeWasOn)
    showToast("The episode paused for the video.", { label: "Resume", onClick: resumeEpisode });
  radioWasOn = episodeWasOn = false;
}

// Which live video the live route shows. The one the listener chose, as the
// station reports it now (so "soon" turns to "live"), until the station no
// longer lists it (it has ended; one being watched stays a while, below);
// before the station's updates have been
// checked, as it was when chosen. With no choice made (a reload, a link, Back
// and Forward), the station's live video now. Only videos that play in the
// page count.
export const LIVE_OVERRUN_MS = 2 * 60 * 60000;
export function liveToShow({ chosen, current, updatesLoaded, at = 0 }) {
  const now = youTubeEmbed(current?.watch) ? current : null;
  if (!chosen) return now;
  // The same video: by id, or, when the choice has none (a pushed
  // notification carries only the link), by its address. (Two broadcasts
  // can share one channel's live link, so an id decides when there is one.)
  const same =
    now &&
    (chosen.id ? now.id === chosen.id : youTubeEmbed(now.watch) === youTubeEmbed(chosen.watch));
  if (same) return now;
  // Opened from a pushed notification: the notification's own link plays,
  // whatever the station's updates say (missing, not live yet, or already
  // moved on), until the listener leaves the live route.
  if (chosen.pushed && youTubeEmbed(chosen.watch)) return chosen;
  if (!youTubeEmbed(chosen.watch)) return null;
  if (!updatesLoaded) return chosen;
  // Ended by the schedule while the listener watches: live broadcasts often
  // run over, so it stays (YouTube's player shows its own end), for up to
  // LIVE_OVERRUN_MS past its scheduled end. Only when the station lists no
  // other broadcast in its place.
  const overrunning =
    !now &&
    chosen.starts != null &&
    chosen.ends != null &&
    at >= chosen.starts &&
    at < chosen.ends + LIVE_OVERRUN_MS;
  return overrunning ? { ...chosen, state: "live" } : null;
}

// What is being watched on the watch page. Both kinds are part of the route,
// so Back (the browser's, or Android's) closes them: a station video by its
// id (#/videos/video/id), the live video as #/listen/live (see liveToShow;
// the choice is let go when the route closes).
// A native iOS YouTube player supplies the app identity the local web
// origin cannot send. Older builds, channel links and other live links still
// open in the browser. In either case audio is offered back afterwards.
export function useWatching(
  { videoId, live: liveRoute, openVideo, openLive, closeVideo },
  currentLive = null,
  updatesLoaded = true,
  now = 0,
) {
  const [chosen, setChosen] = useState(null);
  // Leaving the live route lets the choice go, so a later visit shows what
  // is live then. (Adjusted during render: React's pattern for state that
  // follows a prop.)
  const [onLiveRoute, setOnLiveRoute] = useState(liveRoute);
  if (onLiveRoute !== liveRoute) {
    setOnLiveRoute(liveRoute);
    if (!liveRoute) setChosen(null);
  }
  const watchLive = (update) => {
    track("video_play", { video_id: update.id || "live" });
    if (
      !youTubeEmbed(update.watch) ||
      (Capacitor.getPlatform() === "ios" &&
        (!hasNativeYouTubePlayer() || !youTubeVideoId(update.watch)))
    ) {
      pauseForVideo();
      openPage(update.watch, { onClose: offerAudioBack });
      return;
    }
    // Chosen first, in its own render, so the route's render finds it.
    flushSync(() => setChosen(update));
    openLive();
  };
  // A station video, from a list or from the watch page's Up next (in place
  // of whatever was showing).
  const watchVideo = (video) => {
    track("video_play", { video_id: video.id });
    openVideo(video.id);
  };

  const live = liveRoute
    ? liveToShow({ chosen, current: currentLive, updatesLoaded, at: now })
    : null;
  // The live route with nothing to show (the video has ended): close it.
  const stranded = liveRoute && !live && updatesLoaded;
  useEffect(() => {
    if (stranded) closeVideo();
  }, [stranded, closeVideo]);

  const watching = Boolean(videoId || live);
  useEffect(() => {
    if (!watching) return;
    pauseForVideo();
    return offerAudioBack;
  }, [watching]);

  return {
    watching,
    live: videoId ? null : live,
    watchLive,
    watchVideo,
  };
}

// A YouTube video in the middle of a page (a story's), played where it stands
// and one at a time: { playing, play }. Starting the radio or an episode, in
// the bar under the page, stops it.
export function useVideoInPlace() {
  const [playing, setPlaying] = useState(null);
  const nativeOpening = useRef(false);
  const nativeSession = useRef(null);
  const nativeInstance = useRef(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      nativeSession.current?.close?.();
    };
  }, []);
  const radio = useSyncExternalStore(subscribePlayer, stationIsOn);
  const episode = useSyncExternalStore(subscribeEpisode, episodeOn);
  // Stopped when the sound comes on, not merely while it is on: casting, the
  // station pauses a moment after the tap, and the video would be stopped
  // before it had started.
  const audioOn = Boolean(radio || episode);
  const [audioWas, setAudioWas] = useState(audioOn);
  if (audioWas !== audioOn) {
    setAudioWas(audioOn);
    if (audioOn && playing) setPlaying(null);
  }
  const watching = Boolean(playing);
  useEffect(() => {
    if (audioOn && nativeSession.current) nativeSession.current.close?.();
  }, [audioOn]);
  useEffect(() => {
    if (watching) return offerAudioBack;
  }, [watching]);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden) setPlaying(null);
    };
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  const stop = (instance) => {
    if (nativeInstance.current === instance) nativeSession.current?.close?.();
    setPlaying((active) => (active === instance ? null : active));
  };
  const play = (id, instance = id, start = 0, playlist = false, queue = {}) => {
    if (!(playlist ? validYouTubePlaylistId(id) : validYouTubeId(id)) || nativeOpening.current)
      return;
    if (isOffline()) return showToast("Videos need a connection.");
    track("video_play", { video_id: id });
    if (!watching) pauseForVideo();
    if (Capacitor.getPlatform() === "ios") {
      nativeOpening.current = true;
      nativeInstance.current = instance;
      const close = () => {
        nativeSession.current = null;
        nativeInstance.current = null;
        nativeOpening.current = false;
        offerAudioBack();
      };
      const external = () => {
        if (!alive.current) return close();
        openPage(playlist ? youTubePlaylistUrl(id) : youTubeWatchUrl(id, start, queue), {
          onClose: close,
        });
      };
      if (hasNativeYouTubePlayer()) {
        nativeSession.current = playlist
          ? openNativeYouTubePlaylist(id)
          : openNativeYouTubeVideo(id, start, queue);
        nativeSession.current.then(close, external);
      } else external();
    } else setPlaying(instance);
  };
  return { playing, play, stop };
}
