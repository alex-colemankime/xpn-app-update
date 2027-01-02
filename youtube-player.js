import { Capacitor, registerPlugin } from "@capacitor/core";
import { youTubeEmbed } from "./updates.js";

const player = registerPlugin("YouTubePlayer");
export const validYouTubeId = (id) => id !== "live_stream" && /^[A-Za-z0-9_-]{11}$/.test(id || "");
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
