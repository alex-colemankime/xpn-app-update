// Videos: Brightcove playlists (config.js), together the feed in Discover ›
// Watch, read with Brightcove's Playback API, the public interface its players
// use, and played in the account's own Brightcove Player, so plays are
// counted in Brightcove Analytics (as "wxpn-app").
//
//   - The Playback API needs the player's policy key, which Brightcove serves
//     to every page that embeds the player; the app reads it from the
//     player's config rather than building one in.
//   - Streams are HLS and DASH only, which the Brightcove Player plays on
//     every platform, so the app never handles them itself.
//
// A video: { id, name, artist, detail, description, duration, poster,
// published, archived, tags } where `artist` and `detail` are the name split
// for display ("Julia Jacklin" / "World Cafe · Studio Session & Interview"),
// `duration` seconds and `published` an ISO time. One from the station's old
// video service has the number it had there instead (`archived`, higher for
// newer): Brightcove dates all of those to the days they were moved.

import { useSyncExternalStore } from "react";
import { publicAsset } from "./assets.js";
import { uniqueById } from "./collections.js";
import { useEveryShow } from "./hooks/useEveryShow.js";
import { VIDEO_ACCOUNT, VIDEO_PLAYER, VIDEO_SECTIONS, YOUTUBE_VIDEOS_URL } from "./config.js";
import { featureOn } from "./features.js";
import { withTimeout } from "./net.js";
import { createStore, readJson, writeJson } from "./storage.js";
import { oneLine, searchFold, webUrl } from "./text.js";
import { readYouTubeFeed, youtubeId } from "./youtube-videos.js";

const API = "https://edge.api.brightcove.com/playback/v1/accounts";
const PLAYERS = "https://players.brightcove.net";
const PAGE_SIZE = 48;
// Further pages are longer: a section's videos lie far apart in the long list,
// and one long answer comes sooner than three short ones.
const NEXT_SIZE = 144;

const startsWithWord = (text, word) =>
  word &&
  text.toLowerCase().startsWith(word.toLowerCase()) &&
  /^\W?$/.test(text[word.length] || "");
// After the artist: " - ", ": ", " on " or " | ".
const SEPARATOR = /^\s*(?:[-–—:|]|on\b)\s*/i;

// A video's name as an artist and what it is. Names are written several
// ways: "Artist - What", "Artist on World Cafe | Session", sometimes with the
// artist twice ("Old 97's - Old 97's - World Cafe"). The station's own name
// is not an artist.
export function splitTitle(name, performer = "") {
  const full = oneLine(name);
  let artist = oneLine(performer);
  let rest = full;
  if (artist && startsWithWord(full, artist)) {
    rest = full.slice(artist.length).replace(SEPARATOR, "");
  } else {
    const on = /^(.+?)\s+on\s+(World Cafe\b.*)$/i.exec(full);
    const dash = /^(.+?)\s+[-–—]\s+(.+)$/.exec(full);
    if (on) [, artist, rest] = on;
    else if (dash) [, artist, rest] = dash;
    else if (!artist) return { artist: "", detail: full };
  }
  if (startsWithWord(rest, artist) && SEPARATOR.test(rest.slice(artist.length))) {
    rest = rest.slice(artist.length).replace(SEPARATOR, "");
  }
  const detail = rest.replace(/\s*\|\s*/g, " · ").trim();
  if (/^wxpn$/i.test(artist)) {
    return { artist: "", detail: detail.replace(/^["“](.+)["”]$/, "$1") };
  }
  return detail ? { artist, detail } : { artist: "", detail: artist || full };
}

// A few still have their file's name: "WC-2026-Friko-StillAround-rev03" is
// Friko's "Still Around".
const readable = (name) =>
  name.replace(/^WC-\d{4}-(\w+)-(\w+)-rev\d+$/, (_, artist, song) =>
    `${artist} - ${song}`.replace(/\B[A-Z]/g, " $&"),
  );

// One video from the Playback API, or null when it can't be shown.
export function normalizeVideo(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id ?? "");
  const name = readable(oneLine(raw.name));
  if (!/^\d+$/.test(id) || !name) return null;
  const { artist, detail } = splitTitle(name, raw.custom_fields?.artist_performer);
  const published = Date.parse(raw.published_at || raw.created_at || "");
  const archived = Number(raw.custom_fields?.vuhaus_video_id) || 0;
  return {
    id,
    name,
    artist,
    detail,
    description: oneLine(raw.long_description || raw.description).slice(0, 600),
    duration: Number(raw.duration) > 0 ? Math.round(Number(raw.duration) / 1000) : null,
    poster: webUrl(raw.poster) || webUrl(raw.thumbnail),
    published: !archived && Number.isFinite(published) ? new Date(published).toISOString() : null,
    archived,
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t) => oneLine(t).toLowerCase()).filter(Boolean)
      : [],
  };
}

// A playlist's videos, in its order, each once.
export function parsePlaylist(json) {
  return uniqueById((Array.isArray(json?.videos) ? json.videos : []).map(normalizeVideo));
}

// Where the account's player plays one video: starting at once (with sound
// when the browser allows it, else waiting for a tap), inline on phones, and
// counted as the app in Brightcove Analytics.
export const playerUrl = (id, { account = VIDEO_ACCOUNT, player = VIDEO_PLAYER } = {}) =>
  `${PLAYERS}/${account}/${player}_default/index.html?${new URLSearchParams({
    videoId: id,
    autoplay: "play",
    playsinline: "true",
    applicationId: "wxpn-app",
  })}`;

// The same player in the app's own frame (public/video-player.html), which
// hides the title and description the player draws over the video. It
// falls back to playerUrl if the player can't start there.
export const framedPlayerUrl = (id) =>
  publicAsset(
    `video-player.html?${new URLSearchParams({ account: VIDEO_ACCOUNT, player: VIDEO_PLAYER, video: id })}`,
  );

// Searching what has loaded: artist, title, description and tags.
export function matchVideos(videos, query) {
  const q = searchFold(oneLine(query));
  if (!q) return videos;
  return videos.filter((v) =>
    searchFold(`${v.artist} ${v.detail} ${v.description} ${v.tags.join(" ")}`).includes(q),
  );
}

// ---- Loading -------------------------------------------------------------

// The player's policy key, read once and shared: every collection loading
// at the same moment waits on the same request. A failed read is forgotten,
// so the next load tries again.
let policyKey = null;
function getPolicyKey() {
  policyKey ??= (async () => {
    const response = await fetch(
      `${PLAYERS}/${VIDEO_ACCOUNT}/${VIDEO_PLAYER}_default/config.json`,
      { signal: withTimeout() },
    );
    if (!response.ok) throw new Error(`Videos: player config HTTP ${response.status}`);
    const key = (await response.json())?.video_cloud?.policy_key;
    if (!key) throw new Error("Videos: the player has no policy key");
    return key;
  })().catch((error) => {
    policyKey = null;
    throw error;
  });
  return policyKey;
}

// A Playback API request, with the player's key. Refused (the player has
// replaced its key): the player's config is read again for the new one, and
// the request tried once more with it. Only the key this request used is let
// go, so requests refused together read the config once.
async function playback(path, { what, signal } = {}, retried = false) {
  const keyRead = getPolicyKey();
  const key = await keyRead;
  const response = await fetch(`${API}/${VIDEO_ACCOUNT}/${path}`, {
    headers: { Accept: `application/json;pk=${key}` },
    signal: withTimeout(signal),
  });
  if ((response.status === 401 || response.status === 403) && !retried) {
    if (policyKey === keyRead) policyKey = null;
    return playback(path, { what, signal }, true);
  }
  if (!response.ok) throw new Error(`Videos: ${what} HTTP ${response.status}`);
  return response.json();
}

async function fetchPlaylist(playlist, offset = 0) {
  if (playlist.startsWith("youtube:")) {
    const feed = await readYouTubeFeed(YOUTUBE_VIDEOS_URL);
    const videos = feed[playlist.slice(8)];
    return { videos, next: videos.length, more: false };
  }
  const limit = offset ? NEXT_SIZE : PAGE_SIZE;
  const json = await playback(`playlists/${playlist}?limit=${limit}&offset=${offset}`, {
    what: "playlist",
  });
  // Where the next page starts, and whether there is one, go by how many
  // entries the server sent, before duplicates and unusable ones are dropped,
  // not by what's left to show.
  if (!Array.isArray(json?.videos)) throw new Error("Videos: invalid playlist response");
  const count = json.videos.length;
  const videos = parsePlaylist(json);
  if (count && !videos.length) throw new Error("Videos: no usable videos");
  return { videos, next: offset + count, more: count === limit };
}

// One video, for a watch page opened from a link to a video no list holds.
export async function fetchVideo(id, signal) {
  if (youtubeId(id)) {
    const feed = await readYouTubeFeed(YOUTUBE_VIDEOS_URL);
    if (signal?.aborted) throw signal.reason;
    const video = Object.values(feed)
      .flat()
      .find((v) => v.id === id);
    if (!video) throw new Error("YouTube: video no longer listed");
    return video;
  }
  const json = await playback(`videos/${encodeURIComponent(id)}`, { what: "video", signal });
  const video = normalizeVideo(json);
  if (!video) throw new Error("Videos: unusable video");
  return video;
}

// Every section's first page, shared by Discover › Watch and show pages, and
// kept for a moment offline. Each section keeps its own
// state, so one failing collection shows its own error and retry while the
// others play on:
//   status      "loading" | "live" | "cache" (an earlier list, not refreshed)
//               | "error" (nothing to show)
//   more        whether Brightcove has further pages
//   moreFailed  the last further page couldn't be loaded
//   offset      where the next page starts in Brightcove's list (counted
//               as asked for, apart from the videos shown, which drop
//               repeats)
// A load that failed anywhere is tried again soon rather than after the
// usual wait.
const CACHE_KEY = "xpn.videos.cache";
const STALE_MS = 30 * 60000;
const RETRY_MS = 2 * 60000;
const cached = readJson(CACHE_KEY, null);
const fromCache = (playlist) =>
  (!playlist.startsWith("youtube:") && Array.isArray(cached?.[playlist])
    ? cached[playlist]
    : []
  ).filter(
    (v) => v && typeof v.id === "string" && typeof v.name === "string" && Array.isArray(v.tags),
  );
const videoStore = createStore({
  sections: VIDEO_SECTIONS.map((s) => {
    const videos = fromCache(s.playlist);
    return {
      ...s,
      videos,
      more: true,
      moreFailed: false,
      offset: videos.length,
      status: videos.length ? "cache" : "loading",
    };
  }),
  loadedAt: 0,
  complete: false,
});
let inflight = null;
// Refreshes and further pages run one at a time, in the order asked for, so
// each starts from the list as the one before it left it: a page never
// lands on a list a refresh has since replaced, and a refresh never drops a
// page that loaded while it ran.
let work = Promise.resolve();
const oneAtATime = (job) => {
  const run = work.then(job, job);
  work = run.catch(() => {});
  return run;
};

const updateSection = (playlist, change) =>
  videoStore.set((s) => ({
    ...s,
    sections: s.sections.map((old) =>
      old.playlist === playlist ? { ...old, ...change(old) } : old,
    ),
  }));

export function loadVideos({ force = false } = {}) {
  const state = videoStore.getSnapshot();
  // Switched off by the station (features.js): nothing is fetched, even for
  // the watch page's "More videos" under a live video.
  if (!featureOn("videos")) return null;
  if (!VIDEO_SECTIONS.length || inflight) return inflight;
  const wait = state.complete ? STALE_MS : RETRY_MS;
  if (!force && state.loadedAt && Date.now() - state.loadedAt < wait) return null;
  if (force) {
    videoStore.set({
      ...state,
      sections: state.sections.map((s) =>
        s.videos.length ? s : { ...s, status: "loading", more: true },
      ),
    });
  }
  inflight = oneAtATime(async () => {
    if (!featureOn("videos")) return;
    const results = await Promise.allSettled(VIDEO_SECTIONS.map((s) => fetchPlaylist(s.playlist)));
    // Each section's fresh list, or null where it couldn't be read. With the
    // same videos at its top, the pages after the first stay. Else those the
    // listener had opened are read again too, so the list neither shrinks
    // under them nor keeps a place in Brightcove's list that has since moved
    // (a video taken out shifts everything after it, and the next page would
    // skip what moved up).
    const before = videoStore.getSnapshot();
    const fresh = new Map(
      await Promise.all(
        VIDEO_SECTIONS.map(async (s, i) => {
          const got = results[i].value;
          if (!got) return [s.playlist, null];
          const old = before.sections.find((o) => o.playlist === s.playlist);
          const known = old.status === "live" || old.status === "cache";
          const firstIds = got.videos.map((v) => v.id).join(",");
          // Comparing only a prefix of the deduplicated list can miss a
          // changed first page when the upstream repeats or drops an entry.
          if (known && got.more && firstIds === old.firstIds && !old.moreFailed) {
            const videos = uniqueById([...got.videos, ...old.videos]);
            return [s.playlist, { videos }];
          }
          return [
            s.playlist,
            { ...(await readOn(s.playlist, got, known ? old.offset : 0)), firstIds },
          ];
        }),
      ),
    );
    videoStore.set((s) => ({
      ...s,
      sections: s.sections.map((old) => {
        const got = fresh.get(old.playlist);
        if (got) return { ...old, ...got, status: "live" };
        // One that never loaded has no pages to read on to.
        return old.videos.length && !old.playlist.startsWith("youtube:")
          ? { ...old, status: "cache" }
          : { ...old, videos: [], status: "error", more: false };
      }),
      loadedAt: Date.now(),
      complete: [...fresh.values()].every((page) => page && !page.moreFailed),
    }));
    if (results.some((r) => r.status === "fulfilled")) {
      const { sections } = videoStore.getSnapshot();
      const first = (s) => [s.playlist, s.videos.slice(0, PAGE_SIZE)];
      writeJson(
        CACHE_KEY,
        Object.fromEntries(sections.filter((s) => !s.playlist.startsWith("youtube:")).map(first)),
      );
    }
  }).finally(() => {
    inflight = null;
  });
  return inflight;
}

// A section's list from its first page (`first`), read on page by page
// until it reaches `through` in Brightcove's list: { videos, offset, more,
// moreFailed }. A page that fails ends it there, marked, so "Show more"
// carries on from the right place.
async function readOn(playlist, first, through) {
  const videos = [...first.videos];
  const ids = new Set(videos.map((v) => v.id));
  let { next: offset, more } = first;
  while (featureOn("videos") && more && offset < through) {
    let page;
    try {
      page = await fetchPlaylist(playlist, offset);
    } catch {
      return { videos, offset, more, moreFailed: true };
    }
    for (const v of page.videos) if (!ids.has(v.id) && ids.add(v.id)) videos.push(v);
    ({ next: offset, more } = page);
  }
  return { videos, offset, more, moreFailed: false };
}

// The next page of one section, in turn with refreshes (oneAtATime), from
// wherever the list ends when its turn comes. A page that fails is marked,
// so the screen can say so and offer it again.
const loadingMore = new Set();
const sectionOf = (playlist) =>
  videoStore.getSnapshot().sections.find((s) => s.playlist === playlist);
export function loadMoreVideos(playlist) {
  if (!featureOn("videos") || !sectionOf(playlist)?.more || loadingMore.has(playlist)) return null;
  loadingMore.add(playlist);
  updateSection(playlist, () => ({ moreFailed: false }));
  return oneAtATime(async () => {
    const section = sectionOf(playlist);
    if (!featureOn("videos") || !section?.more) return;
    try {
      const page = await fetchPlaylist(playlist, section.offset);
      updateSection(playlist, (old) => {
        const videos = uniqueById([...old.videos, ...page.videos]);
        // A full page of already-seen videos may mean the provider ignored
        // the offset. Stop automatic paging and let the listener retry.
        if (page.more && videos.length === old.videos.length) return { moreFailed: true };
        return { videos, more: page.more, offset: page.next };
      });
    } catch {
      updateSection(playlist, () => ({ moreFailed: true }));
    }
  }).finally(() => loadingMore.delete(playlist));
}

// Every collection as one feed, newest first, each video once (one can be
// in more than one collection): { videos, status, more, moreFailed }.
// With nothing to show yet: "loading" while any collection still is, and
// "error" only when every one failed. With videos: "cache" when any of them
// couldn't be refreshed. Pure, so it can be tested.
export function oneFeed(sections) {
  const videos = uniqueById(sections.flatMap((s) => s.videos)).sort(
    (a, b) => (b.published || "").localeCompare(a.published || "") || b.archived - a.archived,
  );
  const has = (status) => sections.some((s) => s.status === status);
  // A collection that failed or couldn't be refreshed, beside others that
  // loaded, still says so (and offers Try again).
  const status = videos.length
    ? has("cache") || has("error")
      ? "cache"
      : "live"
    : has("loading") || !sections.length
      ? "loading"
      : sections.every((s) => s.status === "error")
        ? "error"
        : "live";
  return {
    videos,
    status,
    more: sections.some((s) => s.more),
    moreFailed: sections.some((s) => s.moreFailed),
  };
}

// The rows of Discover › Watch, after the sections on the station's YouTube
// channels, and the words a video of each is known by.
const SESSIONS = "World Cafe sessions";
const HIGHLIGHTS = "World Cafe highlights";
const THE_REST = "More from WXPN";
const WORLD_CAFE = /world cafe(?! live\b)|worldcafe/i; // World Cafe Live is a venue.
const ROWS = [
  [SESSIONS, WORLD_CAFE],
  [HIGHLIGHTS, WORLD_CAFE],
  ["Indie Rock Hit Parade", /indie rock hit parade|\birhp\b/i],
  ["Homegrown", /home ?grown|the key\b|key studio/i],
  ["Free at Noon", /free at noon/i],
  ["XPoNential Music Festival", /xponential|xpn ?fest/i],
  ["NON-COMM", /non-? ?comm/i],
  ["Sense of Place", /sense of place/i],
];
// Longer than one song.
const SESSION_S = 9 * 60;
// The end of a name that only says whose video it is: "(Live on World Cafe)",
// "(Recorded Live for The Key Studio Sessions)".
const WHOSE =
  /(?: -)? \((?!.*at home)[^()]*(?:World Cafe(?! live\b)|Indie Rock Hit Parade|Free at Noon|Key Studio Sessions)[^()]*\)$/i;

// What a video is, in a row or on the page of a show (`within`), whose name
// isn't said again.
export const detailWithin = (detail, within) =>
  detail.replace(`${within} · `, "").replace(WHOSE, "");

// shortcut: Brightcove has no such sections, so a video's is read from its
// name, or else from what is said about it, and a row deep in the long list
// takes a few pages to fill. A playlist for each, named in config.js, fills
// its row at once, as Indie Rock Hit Parade's does.
export function rowOf({ name, description = "", tags = [], duration, provider, channel }) {
  if (provider === "youtube")
    return channel === "worldcafe" ? "World Cafe on YouTube" : "WXPN on YouTube";
  const named = (text) => ROWS.findLast(([, words]) => words.test(text))?.[0];
  const row = named(name) || named(`${description} ${tags.join(" ")}`) || THE_REST;
  return row === HIGHLIGHTS && duration > SESSION_S ? SESSIONS : row;
}

// Every video in its row, newest first: [{ label, videos }]. Pure, so it can
// be tested.
export const videoRows = (sections) => groupVideoRows(oneFeed(sections).videos);

// Reuse an already sorted feed rather than sorting the same collection twice.
export function groupVideoRows(videos) {
  const rows = new Map(
    [
      ...ROWS.map(([label]) => label),
      THE_REST,
      ...(YOUTUBE_VIDEOS_URL || videos.some((v) => v.provider === "youtube")
        ? ["World Cafe on YouTube", "WXPN on YouTube"]
        : []),
    ].map((label) => [label, []]),
  );
  for (const video of videos) rows.get(rowOf(video)).push(video);
  return Array.from(rows, ([label, videos]) => ({ label, videos }));
}

// The next page of every collection that has one; rows that ask at the same
// moment share it. Gives back whether it is worth asking again.
let paging = null;
async function nextPages() {
  if (!featureOn("videos")) return false;
  const open = () => videoStore.getSnapshot().sections.filter((s) => s.more);
  paging ??= Promise.all(open().map((s) => loadMoreVideos(s.playlist))).finally(() => {
    paging = null;
  });
  await paging;
  return featureOn("videos") && open().length > 0 && !open().some((s) => s.moreFailed);
}

// Reads on until a row has as many videos as asked for, or there are no more.
export async function fillRow(label, count) {
  await inflight; // A refresh on its way may bring enough.
  if (label !== THE_REST && !ROWS.some(([name]) => name === label)) return;
  const short = () =>
    uniqueById(getVideos().sections.flatMap((s) => s.videos)).filter(
      (video) => rowOf(video) === label,
    ).length < count;
  while (short() && (await nextPages()));
}

// Reads on to the end of every list, for a search to look through, for as long
// as it is `wanted`.
export async function loadEveryVideo(wanted = () => true) {
  await inflight;
  while (wanted() && (await nextPages()));
}

// The videos as they stand (the tests read it; screens use useVideos).
export const getVideos = () => videoStore.getSnapshot();

export function useVideos() {
  useEveryShow(loadVideos, []);
  return useSyncExternalStore(videoStore.subscribe, videoStore.getSnapshot);
}

// What Favorites keeps of a video: enough to list it and open it again.
export const savedVideoItem = (video) => ({
  id: video.id,
  ...(youtubeId(video.id)
    ? { provider: "youtube", youtubeId: youtubeId(video.id), channel: video.channel }
    : {}),
  name: video.name,
  artist: video.artist,
  detail: video.detail,
  poster: video.poster,
  duration: video.duration,
  published: video.published,
  tags: video.tags,
});
