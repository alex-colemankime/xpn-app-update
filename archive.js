// The audio archive: past broadcasts listeners can play on demand. xpn.org
// already lists each archived show's ten newest broadcasts on its show page,
// so the app reads them from there and the station publishes nothing new; a
// podcast feed (standard RSS with audio enclosures) works as a source too. The
// sources are in config.js (VITE_XPN_ARCHIVE_FEEDS).
//
// An episode: { id, show, title, date, duration, audio, image, summary, page,
// aired, feature } where `show` is a show id from the catalog, `date` an ISO
// time (when it aired, as near as is known), `duration` seconds (or null
// until it plays), `aired` the slot it filled ("6am–10am") and `feature` who
// it was about, when the archive names someone. `audio` is a podcast's own
// link; a broadcast from xpn.org gets one only as it plays (findAudio).

import { useSyncExternalStore } from "react";
import { useEveryShow } from "./hooks/useEveryShow.js";
import { ARCHIVE_FEEDS } from "./config.js";
import { featureOn } from "./features.js";
import { siteFetch } from "./net.js";
import { SHOWS } from "./catalog.js";
import { decodeEntities, plainText, webUrl } from "./text.js";
import { createStore, readJson, writeJson } from "./storage.js";
import { slotMinutes } from "./schedule.js";
import { calendarDay, clockLabel, easternParts, easternToEpoch, parseDuration } from "./time.js";

// A podcast feed can hold years of episodes; the app lists the newest.
const PER_FEED = 40;
const newestFirst = (a, b) => b.date.localeCompare(a.date);

// Feed text: CDATA unwrapped, then as plain text.
const plain = (value) =>
  plainText(String(value ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));

// Tag names are plain ("title", "itunes:image"), so they go into the
// pattern as they are.
const tagText = (xml, name) =>
  new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(xml)?.[1] ?? "";
// An attribute's value in double or single quotes (both are valid XML).
const tagAttr = (xml, name, attr) => {
  const m = new RegExp(`<${name}\\b[^>]*\\s${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(xml);
  return decodeEntities(m?.[1] ?? m?.[2] ?? "");
};

// A short, stable id from a feed's guid, for saving and resuming.
function shortHash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33) ^ text.charCodeAt(i);
  return (h >>> 0).toString(36);
}

// The first sentence or so of a description, for the episode sheet.
function summaryOf(text) {
  const s = plain(text);
  if (s.length <= 280) return s;
  const cut = s.slice(0, 280);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(". ") + 1, cut.lastIndexOf(" ")))}…`;
}

// A podcast feed's episodes, newest first. A regular-expression reader rather
// than DOMParser, so it runs the same in tests and in every web view; podcast
// RSS is regular enough for it, and anything unusable is skipped.
export function parsePodcastFeed(xml, show) {
  const text = String(xml ?? "");
  const firstItem = text.search(/<item[\s>]/i);
  const channel = firstItem >= 0 ? text.slice(0, firstItem) : text;
  const channelImage =
    webUrl(tagAttr(channel, "itunes:image", "href")) ||
    webUrl(plain(tagText(tagText(channel, "image"), "url")));
  const items = text.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  return items
    .map((item) => {
      const audio = webUrl(tagAttr(item, "enclosure", "url"));
      const type = tagAttr(item, "enclosure", "type");
      const title = plain(tagText(item, "title"));
      const at = Date.parse(plain(tagText(item, "pubDate")));
      if (!audio || !title || !Number.isFinite(at) || (type && !/^audio\//i.test(type))) {
        return null;
      }
      const guid = plain(tagText(item, "guid")) || audio;
      return {
        id: `${show}-${shortHash(guid)}`,
        show,
        title,
        date: new Date(at).toISOString(),
        duration: parseDuration(plain(tagText(item, "itunes:duration"))),
        audio,
        image: webUrl(tagAttr(item, "itunes:image", "href")) || channelImage,
        summary: summaryOf(tagText(item, "description") || tagText(item, "itunes:summary")),
        page: webUrl(plain(tagText(item, "link"))),
      };
    })
    .filter(Boolean)
    .sort(newestFirst);
}

// A show page's archive on xpn.org: one element per broadcast, carrying
//   data-track-guid   its id, which its audio is asked for by (findAudio)
//   data-track-title  a dated one, "Sleepy Hollow - 10.04.2026", "… - 08.28.26
//                     (Tim Curry)" or "LOTL December 25 2026" (the station's
//                     recorder), or a feature's, "Friko on World Cafe"
//   data-track-url    a link that no longer opens, though its file's name still
//                     says when it was uploaded (20261002065218_…)
// A dated title becomes the day it aired ("Sunday, October 4"), placed in the
// show's slot that day; a feature keeps its name, dated by its upload.
const BROADCAST_DAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "long",
  month: "long",
  day: "numeric",
});
// prettier-ignore
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];
const DATED = new RegExp(
  String.raw`(?:[-–—]\s*(\d{1,2})\.(\d{1,2})\.|\s(${MONTHS.join("|")}) (\d{1,2}),? )` +
    String.raw`(?:20)?(\d{2})\s*(?:\((.+)\))?\s*$`,
);
const pad2 = (n) => String(n).padStart(2, "0");
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pageAttr = (tag, name) =>
  decodeEntities(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i").exec(tag)?.[1] ?? "");

export function parseArchivePage(html, { show, name = "", schedule = [] }) {
  const tags =
    String(html ?? "").match(/<[a-z]+\b[^>]*\sdata-track-guid\s*=\s*"[^"]*"[^>]*>/gi) || [];
  const seen = new Set();
  const episodes = [];
  for (const tag of tags) {
    const id = pageAttr(tag, "data-track-guid");
    const raw = plain(pageAttr(tag, "data-track-title"));
    if (!id || !raw) continue;
    const dated = DATED.exec(raw);
    const uploaded = /\/(\d{4})(\d{2})(\d{2})\d{6}[_-]/.exec(pageAttr(tag, "data-track-url"));
    const [month, date, monthName, dateAfter, year] = dated?.slice(1) || [];
    const day = calendarDay(
      dated
        ? `20${year}-${pad2(month || MONTHS.indexOf(monthName) + 1)}-${pad2(date || dateAfter)}`
        : uploaded?.slice(1, 4).join("-"),
    );
    if (!day) continue;
    const weekday = easternParts(new Date(`${day}T16:00:00Z`)).day;
    const slot = schedule.find((s) => s.days?.includes(weekday));
    const at = (slot && easternToEpoch(day, slot.start)) ?? Date.parse(`${day}T16:00:00Z`);
    const title = dated
      ? BROADCAST_DAY.format(new Date(`${day}T12:00:00Z`))
      : (name && raw.replace(new RegExp(`\\s*on\\s*${escapeRegExp(name)}\\s*$`, "i"), "").trim()) ||
        raw;
    const feature = dated?.[6] || "";
    // The same broadcast listed twice on the page is kept once: the same id,
    // or the same title on the same day. Two sessions that share a title
    // ("Friko on World Cafe") on different days are both kept.
    const key = `${title}|${feature}|${day}`;
    if (seen.has(id) || seen.has(key)) continue;
    seen.add(id).add(key);
    episodes.push({
      id,
      show,
      title,
      feature,
      date: new Date(at).toISOString(),
      duration: null,
      audio: "",
      image: "",
      summary: "",
      page: "",
      aired: dated && slot ? `${clockLabel(slot.start)}–${clockLabel(slot.end)}` : "",
    });
  }
  return episodes.sort(newestFirst);
}

// How long a dated broadcast ran, in seconds: its slot in the show's
// schedule that day. The length shown until its own is known; 0 when there is
// no slot (a feature, or a show off the FM schedule). Works for a saved
// episode too, which keeps the show and the moment it aired.
export function slotLength(episode) {
  const show = SHOWS[episode?.show];
  if (!episode?.aired || !show?.schedule?.length || !Date.parse(episode.date)) return 0;
  const { day, time } = easternParts(new Date(episode.date));
  const slot = show.schedule.find((s) => s.days.includes(day) && s.start === time);
  return slot ? slotMinutes(slot) * 60 : 0;
}

// Episodes kept on the device, checked the same way as a feed's.
export function normalizeEpisodes(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (e) =>
        e &&
        typeof e.id === "string" &&
        typeof e.title === "string" &&
        typeof e.show === "string" &&
        Number.isFinite(Date.parse(e.date)),
    )
    .map((e) => ({
      ...e,
      audio: webUrl(e.audio),
      image: webUrl(e.image),
      page: webUrl(e.page),
      duration: Number.isFinite(e.duration) ? e.duration : null,
      summary: typeof e.summary === "string" ? e.summary : "",
      aired: typeof e.aired === "string" ? e.aired : "",
      feature: typeof e.feature === "string" ? e.feature : "",
    }))
    .sort(newestFirst);
}

// One source's episodes: a podcast feed, or an xpn.org show page. The show's
// own artwork stands for each episode (the archive's is a generic image).
export function parseSource(text, show) {
  const info = SHOWS[show] || {};
  const episodes = /<rss[\s>]/i.test(text)
    ? parsePodcastFeed(text, show)
    : parseArchivePage(text, { show, name: info.name, schedule: info.schedule });
  return episodes.map((e) => ({ ...e, image: e.image || info.img || "" }));
}

async function readFeed({ url, show }) {
  const response = await siteFetch(url);
  if (!response.ok) throw new Error(`Archive: HTTP ${response.status}`);
  return parseSource(await response.text(), show).slice(0, PER_FEED);
}

// Shared by every screen that shows episodes: loaded once when first needed,
// refreshed when stale, and the last good list kept for offline use. A load
// that failed, wholly or in part (not `complete`), is tried again soon rather
// than after the usual wait.
const CACHE_KEY = "xpn.archive.cache";
const STALE_MS = 30 * 60000;
const RETRY_MS = 2 * 60000;
const cachedEpisodes = normalizeEpisodes(readJson(CACHE_KEY, null)?.episodes);
const archiveStore = createStore({
  episodes: cachedEpisodes,
  loading: !cachedEpisodes.length,
  loadedAt: 0,
  complete: false,
});
let inflight = null;

export function loadArchive({ force = false } = {}) {
  const state = archiveStore.getSnapshot();
  // Switched off by the station (features.js): nothing is fetched.
  if (!featureOn("archive") || !ARCHIVE_FEEDS.length) return null;
  if (inflight) return inflight;
  const wait = state.complete ? STALE_MS : RETRY_MS;
  if (!force && state.loadedAt && Date.now() - state.loadedAt < wait) return null;
  if (!state.episodes.length) archiveStore.set({ ...state, loading: true });
  inflight = Promise.allSettled(ARCHIVE_FEEDS.map(readFeed))
    .then((read) => {
      // A source that can't be read keeps the episodes it had, so one failing
      // page never empties its show. An empty answer counts as not read when
      // the show had episodes: a feed glitch, not a show with no archive.
      let complete = true;
      const episodes = ARCHIVE_FEEDS.flatMap(({ show }, i) => {
        const had = state.episodes.filter((e) => e.show === show);
        const got = read[i].value;
        if (got?.length || (got && !had.length)) return got;
        complete = false;
        return had;
      }).sort(newestFirst);
      writeJson(CACHE_KEY, { episodes });
      archiveStore.set({ episodes, loading: false, loadedAt: Date.now(), complete });
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

// Whether the archive may still be about to list an episode: its first load
// this session hasn't finished (a list kept from last time shows while it
// runs, with `loading` false). Switched off, it never will.
export const archiveSearching = (state) =>
  featureOn("archive") && ARCHIVE_FEEDS.length > 0 && (state.loading || !state.loadedAt);

// The archive as it stands (the tests read it; screens use the hook below).
export const getArchive = () => archiveStore.getSnapshot();
export const subscribeArchive = archiveStore.subscribe;

// `on` false reads what is there and asks for nothing.
export function useArchive(on = true) {
  useEveryShow(() => on && loadArchive(), [on]);
  return useSyncExternalStore(archiveStore.subscribe, archiveStore.getSnapshot);
}

// One show's archive episodes.
export const episodesOf = (archive, showId) => archive.episodes.filter((e) => e.show === showId);

// The broadcast a song played in, and how far into it, for a song from the
// station's playlist (`at`, its moment in ms). Only dated broadcasts, whose
// recording starts with their slot; a feature (a World Cafe session) may be
// an excerpt, so a song's time says nothing about where it is in the file.
// A few seconds early, so the song isn't joined mid-note.
const LEAD_S = 5;
export function episodeAt(episodes, at) {
  if (!Number.isFinite(at)) return null;
  for (const episode of episodes) {
    if (!episode.aired) continue;
    const start = Date.parse(episode.date);
    const length = episode.duration || slotLength(episode);
    const offset = (at - start) / 1000;
    if (offset >= 0 && offset < length) return { episode, from: Math.max(0, offset - LEAD_S) };
  }
  return null;
}

// A broadcast's audio. xpn.org gives out a link when asked by the broadcast's
// id, as its own player does; the link runs out after about four and a half
// hours, and is asked for again after four. It keeps a broadcast for about a
// year, long after its page stops listing it. (Its answer names a staff
// member by email: read only what is needed here, and never keep the rest.)
const AUDIO_LOOKUP = "https://tools.xpn.org/xpnRecast/v3/content.php?id=";
const LINK_LASTS_MS = 4 * 3600000;
// A podcast's own link was never asked for, so it never runs out.
export const needsLink = ({ audio, askedAt = Infinity }, now = Date.now()) =>
  !audio || now - askedAt > LINK_LASTS_MS;

// Rejects with { reason }: "gone" once xpn.org no longer has the broadcast,
// "unanswered" when it can't be asked.
export async function findAudio(episode) {
  const failed = (reason) => Object.assign(new Error(`Episode ${reason}`), { reason });
  let found;
  try {
    const response = await siteFetch(AUDIO_LOOKUP + encodeURIComponent(episode.id));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    found = await response.json();
  } catch {
    throw failed("unanswered");
  }
  const audio = webUrl(found?.url);
  if (!audio) throw failed("gone");
  return { audio, askedAt: Date.now(), duration: Number(found.duration) || null };
}
