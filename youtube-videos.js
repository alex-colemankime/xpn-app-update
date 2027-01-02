// Public YouTube metadata only. The app never requests the media itself:
// the official YouTube player handles playback. The station publishes a
// small, regularly refreshed JSON feed (tools/fetch-youtube-videos.mjs).
import { siteFetch } from "./net.js";
import { oneLine, webUrl } from "./text.js";

export const YOUTUBE_CHANNELS = [
  { key: "worldcafe", label: "World Cafe on YouTube", handle: "@worldcafe" },
  { key: "wxpn", label: "WXPN on YouTube", handle: "@wxpn" },
];
export const youtubeId = (id) =>
  typeof id === "string" && /^yt:[\w-]{11}$/.test(id) ? id.slice(3) : null;

const MAX_AGE = 7 * 86400000;
export function parseYouTubeFeed(feed, now = Date.now()) {
  const generated = Date.parse(feed?.generatedAt);
  if (
    feed?.version !== 1 ||
    !Number.isFinite(generated) ||
    generated > now + 300000 ||
    now - generated > MAX_AGE ||
    !feed.channels ||
    !YOUTUBE_CHANNELS.every(({ key }) => Array.isArray(feed.channels[key]))
  )
    throw new Error("YouTube: invalid or expired feed");

  return Object.fromEntries(
    YOUTUBE_CHANNELS.map(({ key }) => {
      const videos = feed.channels[key].slice(0, 200);
      const result = new Map();
      for (const v of videos) {
        if (!v || typeof v.id !== "string" || !/^[\w-]{11}$/.test(v.id)) continue;
        if (v.embeddable !== true || v.public !== true || v.live !== false) continue;
        const name = oneLine(v.title);
        const published = Date.parse(v.published);
        if (!name || !Number.isFinite(published)) continue;
        const id = "yt:" + v.id;
        result.set(id, {
          id,
          provider: "youtube",
          youtubeId: v.id,
          channel: key,
          name,
          artist: "",
          detail: name,
          description: oneLine(v.description).slice(0, 600),
          duration: Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null,
          poster: webUrl(v.poster),
          published: new Date(published).toISOString(),
          archived: 0,
          tags: key === "worldcafe" ? ["worldcafe"] : [],
        });
      }
      if (videos.length && !result.size) throw new Error("YouTube: no usable videos");
      return [key, [...result.values()]];
    }),
  );
}
let pending;
export function readYouTubeFeed(url) {
  if (!url) return Promise.reject(new Error("YouTube feed is not configured"));
  pending ??= (async () => {
    const response = await siteFetch(url);
    if (!response.ok) throw new Error("YouTube: feed HTTP " + response.status);
    return parseYouTubeFeed(await response.json());
  })().finally(() => {
    pending = null;
  });
  return pending;
}
