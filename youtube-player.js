import { Capacitor, registerPlugin } from "@capacitor/core";
import { youTubeEmbed, youTubeTime, youTubeQueue } from "./updates.js";

const player = registerPlugin("YouTubePlayer");
export const validYouTubeId = (id) =>
  !["live_stream", "videoseries"].includes(id) && /^[A-Za-z0-9_-]{11}$/.test(id || "");
export const youTubeWatchUrl = (id, start = 0, queue = {}) =>
  validYouTubeId(id)
    ? `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}${queue.list ? `&list=${queue.list}` : ""}${queue.index ? `&index=${queue.index}` : ""}`
    : null;
export const youTubeVideoQueue = (url) => (youTubeVideoId(url) ? youTubeQueue(new URL(url)) : {});
export function youTubeStartSeconds(address) {
  if (!youTubeVideoId(address)) return 0;
  return youTubeTime(new URL(address));
}
export function youTubeVideoId(url) {
  const embed = youTubeEmbed(url);
  if (!embed) return null;
  const id = new URL(embed).pathname.split("/").at(-1);
  return validYouTubeId(id) ? id : null;
}
export const hasNativeYouTubePlayer = () =>
  Capacitor.getPlatform() === "ios" && Capacitor.isPluginAvailable("YouTubePlayer");
let nextSession = 0;
let activeSession = null;
function openNative(options) {
  if (activeSession) return Promise.reject(new Error("A YouTube player is already open."));
  const sessionId = Date.now() + ":" + ++nextSession + ":" + Math.random().toString(36).slice(2);
  activeSession = sessionId;
  const promise = player.open({ ...options, sessionId }).finally(() => {
    if (activeSession === sessionId) activeSession = null;
  });
  promise.close = () => closeNativeYouTubePlayer(sessionId);
  return promise;
}
// Old React teardown must never dismiss a later native session.
export function closeNativeYouTubePlayer(sessionId = activeSession) {
  if (!sessionId || !hasNativeYouTubePlayer()) return Promise.resolve();
  return player.close({ sessionId }).catch(() => {});
}
export const openNativeYouTubeVideo = (id, start = 0, queue = {}) => {
  if (!validYouTubeId(id) || !hasNativeYouTubePlayer())
    return Promise.reject(new Error("The native YouTube player is unavailable."));
  return openNative({
    videoId: id,
    ...(start > 0 ? { startSeconds: start } : {}),
    ...(queue.list ? { playlistId: queue.list } : {}),
    ...(queue.index ? { index: queue.index } : {}),
  });
};

export const validYouTubePlaylistId = (id) =>
  typeof id === "string" && /^[A-Za-z0-9_-]{10,128}$/.test(id);
export function youTubePlaylistId(address) {
  try {
    const url = new URL(address);
    const host = url.hostname.replace(/^(www|m)\./, "");
    const id = url.searchParams.get("list");
    return url.protocol === "https:" &&
      ["youtube.com", "youtube-nocookie.com"].includes(host) &&
      ["/playlist", "/embed/videoseries"].includes(url.pathname) &&
      validYouTubePlaylistId(id)
      ? id
      : null;
  } catch {
    return null;
  }
}
export const youTubePlaylistUrl = (id) =>
  validYouTubePlaylistId(id) ? `https://www.youtube.com/playlist?list=${id}` : null;
export const youTubePlaylistEmbed = (id) =>
  validYouTubePlaylistId(id)
    ? `https://www.youtube-nocookie.com/embed/videoseries?list=${id}&autoplay=1&playsinline=1&rel=0`
    : null;
export const openNativeYouTubePlaylist = (id) => {
  if (!validYouTubePlaylistId(id) || !hasNativeYouTubePlayer())
    return Promise.reject(new Error("The native YouTube player is unavailable."));
  return openNative({ playlistId: id });
};
