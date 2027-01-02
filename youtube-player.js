import { Capacitor, registerPlugin } from "@capacitor/core";
import { youTubeEmbed } from "./updates.js";

const player = registerPlugin("YouTubePlayer");
export const validYouTubeId = (id) =>
  !["live_stream", "videoseries"].includes(id) && /^[A-Za-z0-9_-]{11}$/.test(id || "");
export const youTubeWatchUrl = (id, start = 0) =>
  validYouTubeId(id) ? `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}` : null;
export function youTubeStartSeconds(address) {
  if (!youTubeVideoId(address)) return 0;
  const params = new URL(address).searchParams;
  const raw = params.get("start") || params.get("t") || "";
  const time = /^\d+$/.test(raw)
    ? Number(raw)
    : (() => {
        const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw);
        return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
      })();
  return Number.isSafeInteger(time) && time > 0 && time <= 86400 ? time : 0;
}
export function youTubeVideoId(url) {
  const embed = youTubeEmbed(url);
  if (!embed) return null;
  const id = new URL(embed).pathname.split("/").at(-1);
  return validYouTubeId(id) ? id : null;
}
export const hasNativeYouTubePlayer = () =>
  Capacitor.getPlatform() === "ios" && Capacitor.isPluginAvailable("YouTubePlayer");
export const openNativeYouTubeVideo = (id, start = 0) => {
  if (!validYouTubeId(id) || !hasNativeYouTubePlayer()) {
    return Promise.reject(new Error("The native YouTube player is unavailable."));
  }
  return player.open({ videoId: id, ...(start > 0 ? { startSeconds: start } : {}) });
};

export const validYouTubePlaylistId = (id) =>
  typeof id === "string" && /^[A-Za-z0-9_-]{10,128}$/.test(id);
export function youTubePlaylistId(address) {
  try {
    const url = new URL(address);
    const host = url.hostname.replace(/^(www|m)\./, "");
    const id = url.searchParams.get("list");
    return ["youtube.com", "youtube-nocookie.com"].includes(host) &&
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
  return player.open({ playlistId: id });
};
