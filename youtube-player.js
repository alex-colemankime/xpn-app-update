import { Capacitor, registerPlugin } from "@capacitor/core";
import { youTubeEmbed } from "./updates.js";

const player = registerPlugin("YouTubePlayer");
export const validYouTubeId = (id) => /^[A-Za-z0-9_-]{11}$/.test(id || "");
export const youTubeWatchUrl = (id) =>
  validYouTubeId(id) ? `https://www.youtube.com/watch?v=${id}` : null;
export function youTubeVideoId(url) {
  const embed = youTubeEmbed(url);
  if (!embed) return null;
  const id = new URL(embed).pathname.split("/").at(-1);
  return validYouTubeId(id) ? id : null;
}
export const hasNativeYouTubePlayer = () =>
  Capacitor.getPlatform() === "ios" && Capacitor.isPluginAvailable("YouTubePlayer");
export const openNativeYouTubeVideo = (id) => {
  if (!validYouTubeId(id) || !hasNativeYouTubePlayer()) {
    return Promise.reject(new Error("The native YouTube player is unavailable."));
  }
  return player.open({ videoId: id });
};
