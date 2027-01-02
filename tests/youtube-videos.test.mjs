import { test } from "node:test";
import assert from "node:assert/strict";
import { parseYouTubeFeed, youtubeId } from "../youtube-videos.js";
import { generateYouTubeFeed, durationSeconds } from "../tools/fetch-youtube-videos.mjs";
import { parseRoute, routeHash } from "../hooks/useRoute.js";
import { groupVideoRows, savedVideoItem } from "../videos.js";

const NOW = new Date("2027-01-01T20:00:00Z");
const a = {
  id: "abcdefghijk",
  title: "A test performance",
  description: "Fixture",
  poster: "https://example.org/photo.jpg",
  published: NOW.toISOString(),
  duration: 90,
  public: true,
  embeddable: true,
  live: false,
};
const feed = (rows = [a]) => ({
  version: 1,
  generatedAt: NOW.toISOString(),
  channels: { worldcafe: rows, wxpn: [] },
});
test("YouTube metadata is normalized, source-specific, deduplicated and gated", () => {
  const parsed = parseYouTubeFeed(
    feed([a, a, { ...a, id: "lmnopqrstuv", embeddable: false }]),
    +NOW,
  );
  assert.equal(parsed.worldcafe.length, 1);
  assert.equal(parsed.worldcafe[0].channel, "worldcafe");
  assert.equal(youtubeId(parsed.worldcafe[0].id), a.id);
  assert.equal(youtubeId("yt:invalid"), null);
  assert.equal(savedVideoItem(parsed.worldcafe[0]).provider, "youtube");
  assert.equal(
    groupVideoRows(parsed.worldcafe).find((r) => r.label === "World Cafe on YouTube").videos.length,
    1,
  );
  assert.throws(() => parseYouTubeFeed(feed(), +NOW + 8 * 86400000));
  assert.throws(() => parseYouTubeFeed({ ...feed(), channels: {} }, +NOW));
});
test("route round-trips namespaced YouTube IDs without accepting invalid IDs", () => {
  const route = parseRoute("#/videos/video/yt%3Aabcdefghijk");
  assert.equal(route.videoId, "yt:abcdefghijk");
  assert.equal(parseRoute(routeHash(route)).videoId, route.videoId);
  assert.equal(parseRoute("#/videos/video/yt%3Ainvalid").videoId, null);
});
test("official API metadata importer verifies channel, embeddability and availability", async () => {
  const requests = [];
  const fetcher = async (url) => {
    const u = new URL(url);
    requests.push(u.pathname);
    const items = u.pathname.endsWith("/channels")
      ? [{ id: "channel-fixture", contentDetails: { relatedPlaylists: { uploads: "uploads" } } }]
      : u.pathname.endsWith("/playlistItems")
        ? [a.id, "lmnopqrstuv"].map((videoId) => ({ contentDetails: { videoId } }))
        : [a.id, "lmnopqrstuv"].map((id) => ({
            id,
            snippet: {
              channelId: "channel-fixture",
              title: a.title,
              publishedAt: a.published,
              liveBroadcastContent: "none",
            },
            status: { privacyStatus: "public", embeddable: id === a.id, uploadStatus: "processed" },
            contentDetails: { duration: "PT1M30S" },
          }));
    return { ok: true, json: async () => ({ items }) };
  };
  const result = await generateYouTubeFeed({ key: "fixture", fetcher, now: NOW });
  assert.equal(result.channels.wxpn.length, 1);
  assert.equal(result.channels.worldcafe[0].duration, 90);
  assert.equal(requests.length, 6);
  assert.equal(durationSeconds("PT1H2M3S"), 3723);
  assert.equal(durationSeconds("bad"), 0);
});

test("YouTube story timestamps are retained without accepting unverified video addresses", async () => {
  const { youTubeStartSeconds, youTubeWatchUrl, youTubeVideoId } =
    await import("../youtube-player.js");
  assert.equal(youTubeStartSeconds("https://www.youtube.com/embed/abcdefghijk?start=9"), 9);
  assert.equal(youTubeStartSeconds("https://youtu.be/abcdefghijk?t=1m12s"), 72);
  assert.equal(youTubeStartSeconds("https://youtu.be/abcdefghijk#t=42s"), 42);
  assert.equal(youTubeStartSeconds("https://youtube.com/watch?v=abcdefghijk&time_continue=8"), 8);
  assert.equal(youTubeVideoId("http://youtu.be/abcdefghijk"), null);
  assert.equal(youTubeVideoId("https://youtu.be/abcdefghij"), null);
  const { youTubeEmbed } = await import("../updates.js");
  assert.match(youTubeEmbed("https://youtu.be/abcdefghijk?t=3s"), /&start=3$/);
  assert.equal(
    youTubeEmbed("https://youtube.com/embed/videoseries?list=PLsampleplaylist123"),
    null,
  );
  assert.equal(youTubeEmbed("https://youtube.com/embed/live_stream?channel=invalid"), null);
  assert.equal(youTubeStartSeconds("https://youtu.be/abcdefghijk?t=999999999"), 0);
  assert.equal(youTubeStartSeconds("https://example.org/video?t=45"), 0);
  assert.equal(youTubeVideoId("https://www.youtube.com/embed/live_stream?channel=UC123"), null);
  assert.equal(
    youTubeWatchUrl("abcdefghijk", 9),
    "https://www.youtube.com/watch?v=abcdefghijk&t=9s",
  );
});

test("YouTube playlist embeds have a distinct validated identifier and URLs", async () => {
  const { youTubePlaylistId, youTubePlaylistUrl, youTubePlaylistEmbed, youTubeVideoId } =
    await import("../youtube-player.js");
  const address = "https://www.youtube.com/embed/videoseries?list=PLsampleplaylist123";
  const id = youTubePlaylistId(address);
  assert.equal(id, "PLsampleplaylist123");
  assert.equal(youTubeVideoId(address), null);
  assert.equal(youTubePlaylistUrl(id), "https://www.youtube.com/playlist?list=PLsampleplaylist123");
  assert.match(youTubePlaylistEmbed(id), /videoseries\?list=PLsampleplaylist123/);
  assert.equal(youTubePlaylistId("https://example.org/playlist?list=PLsampleplaylist123"), null);
});
