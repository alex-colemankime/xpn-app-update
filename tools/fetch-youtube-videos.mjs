// Metadata-only importer: station server/CI uses a restricted YouTube Data
// API key, never shipped in the app. No media requests are performed.
import { writeFile, rename } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const CHANNELS = { worldcafe: "@worldcafe", wxpn: "@wxpn" };
const API = "https://www.googleapis.com/youtube/v3";
export function durationSeconds(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || "");
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
}
export async function generateYouTubeFeed({
  key,
  handles = CHANNELS,
  fetcher = fetch,
  now = new Date(),
}) {
  if (!key) throw new Error("YOUTUBE_API_KEY is required");
  const get = async (resource, params) => {
    const res = await fetcher(`${API}/${resource}?${new URLSearchParams({ ...params, key })}`, {
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`YouTube ${resource} HTTP ${res.status}`);
    const body = await res.json();
    if (!Array.isArray(body?.items)) throw new Error(`YouTube ${resource}: malformed response`);
    return body.items;
  };
  const channels = {};
  // Two public uploads playlists; one bounded request each, plus status/details
  // for the resulting 50 IDs, rather than expensive channel search per user.
  for (const channel of Object.keys(CHANNELS)) {
    const handle = handles[channel] || CHANNELS[channel];
    const selector = /^UC[\w-]{22}$/.test(handle) ? { id: handle } : { forHandle: handle };
    const [info] = await get("channels", { part: "contentDetails", ...selector });
    const channelId = info?.id;
    const uploads = info?.contentDetails?.relatedPlaylists?.uploads;
    if (!channelId || !uploads) throw new Error(`YouTube channel not found: ${channel}`);
    const entries = await get("playlistItems", {
      part: "contentDetails",
      playlistId: uploads,
      maxResults: "50",
    });
    const ids = [
      ...new Set(
        entries.map((v) => v.contentDetails?.videoId).filter((id) => /^[\w-]{11}$/.test(id || "")),
      ),
    ];
    const rows = ids.length
      ? await get("videos", { part: "snippet,contentDetails,status", id: ids.join(",") })
      : [];
    const byId = new Map(rows.map((row) => [row.id, row]));
    channels[channel] = ids.flatMap((id) => {
      const v = byId.get(id);
      const s = v?.snippet;
      const status = v?.status;
      const content = v?.contentDetails;
      if (
        !s ||
        s.channelId !== channelId ||
        status?.privacyStatus !== "public" ||
        status?.embeddable !== true ||
        status?.uploadStatus !== "processed" ||
        s.liveBroadcastContent !== "none" ||
        content?.regionRestriction ||
        content?.contentRating?.ytRating === "ytAgeRestricted"
      )
        return [];
      const duration = durationSeconds(content?.duration);
      if (!duration || !s.title || !s.publishedAt) return [];
      return [
        {
          id,
          title: s.title,
          description: s.description,
          published: s.publishedAt,
          duration,
          poster: (s.thumbnails?.maxres || s.thumbnails?.high || s.thumbnails?.medium)?.url,
          public: true,
          embeddable: true,
          live: false,
        },
      ];
    });
  }
  return { version: 1, generatedAt: now.toISOString(), channels };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = process.argv[2];
  if (!output) throw new Error("Usage: node tools/fetch-youtube-videos.mjs output.json");
  const feed = await generateYouTubeFeed({
    key: process.env.YOUTUBE_API_KEY,
    handles: {
      worldcafe: process.env.YOUTUBE_WORLD_CAFE_CHANNEL,
      wxpn: process.env.YOUTUBE_WXPN_CHANNEL,
    },
  });
  await writeFile(output + ".tmp", JSON.stringify(feed) + "\n");
  await rename(output + ".tmp", output);
  console.log(
    "Wrote public video metadata:",
    Object.entries(feed.channels)
      .map(([name, rows]) => `${name}: ${rows.length}`)
      .join(", "),
  );
}
