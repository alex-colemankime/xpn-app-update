// Stories from xpn.org/read: the site's own posts, read with WordPress's REST
// API, newest first. Each comes with all its words, so one opens at once and
// can be read without signal.
//
// A story: { id, title, summary, topic, author, published (ISO), url, photo,
// thumb, alt, credit, words }. `summary` is the line its writer gave it, if
// any. `words` is the writer's HTML. It is never put on a page as it is:
// components/StoryBody.jsx draws the parts it knows.

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getFavorite } from "./favorites.js";
import { uniqueById } from "./collections.js";
import { featureOn } from "./features.js";
import { useEveryShow } from "./hooks/useEveryShow.js";
import { foldName, HOSTS } from "./hosts.js";
import { siteFetch } from "./net.js";
import { createStore, readJson, writeJson } from "./storage.js";
import { nameKey, plainText, webUrl } from "./text.js";
import { easternParts, shiftDate, shortDay } from "./time.js";

const API = "https://xpn.org/wp-json/wp/v2/posts";
const PAGE_SIZE = 20;
// A list is read again after half an hour, and one that failed sooner.
const STALE_MS = 30 * 60000;
const RETRY_MS = 2 * 60000;
const FIELDS = {
  _embed: "wp:featuredmedia",
  _fields:
    "id,date_gmt,link,title.rendered,excerpt.rendered,content.rendered,acf.components,categories," +
    "reader_revenue_schema.author,_links.wp:featuredmedia,_embedded",
};
// Past giveaways, job posts, and posts nobody has sorted yet (tests, mostly).
const LEFT_OUT = "16622,16617,1";
// The site's categories that are a series with a name, said beside the day.
// The rest ("Music", "News") would only repeat themselves down a list.
const TOPICS = [
  [67, "World Cafe"],
  [16862, "Concert review"],
  [16534, "Free at Noon"],
];

// ---- A story from the feed -------------------------------------------------

const escaped = (value) =>
  String(value ?? "").replace(/[&<>"]/g, (mark) => `&#${mark.charCodeAt(0)};`);

// From 2022 to 2025 the site built its stories from these pieces, and left
// the post's own content empty.
const PIECES = {
  bodytext: ({ body }) => body,
  embedcode: ({ code }) => code,
  quote: ({ quote }) => `<blockquote>${escaped(quote)}</blockquote>`,
  video: ({ videourl, title }) =>
    videourl && `<iframe src="${escaped(videourl)}" title="${escaped(title)}"></iframe>`,
  carousel: ({ images }) =>
    (Array.isArray(images) ? images : [])
      .filter((image) => image && typeof image === "object")
      .map(
        ({ sizes, url, width, height, alt, caption }) =>
          `<figure><img src="${escaped(sizes?.large || url)}" width="${+width}" height="${+height}" ` +
          `alt="${escaped(alt)}"><figcaption>${escaped(caption)}</figcaption></figure>`,
      )
      .join(""),
  setlist: ({ song_list: songs }) =>
    Array.isArray(songs) &&
    songs.some((s) => s?.song_title) &&
    `<h3>Set list</h3><ol>${songs
      .filter((s) => s?.song_title)
      .map((s) => `<li>${escaped(s.song_title)}</li>`)
      .join("")}</ol>`,
};
function wordsOf({ content, acf }) {
  const pieces = Array.isArray(acf?.components) ? acf.components : [];
  const rendered = typeof content?.rendered === "string" ? content.rendered.trim() : "";
  const legacy = () =>
    pieces
      .filter((piece) => piece && Object.hasOwn(PIECES, piece.acf_fc_layout))
      .map((piece) => PIECES[piece.acf_fc_layout](piece))
      .filter((part) => typeof part === "string")
      .join("");
  return (rendered || legacy()).replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/gi, "");
}

// One post as a story, or null when it can't be read here.
export function parseStory(raw) {
  const id = String(raw?.id ?? "");
  const title = plainText(raw?.title?.rendered);
  const published = Date.parse(`${raw?.date_gmt}Z`);
  if (!/^\d+$/.test(id) || !title || !Number.isFinite(published)) return null;
  const words = wordsOf(raw);
  if (!words) return null;
  // Where nobody wrote a summary, the site makes one of the story's start,
  // cut off with "[…]" if there is more.
  const summary = plainText(raw.excerpt?.rendered);
  const repeats = /\[…\]$/.test(summary) || plainText(words).includes(summary.slice(0, 40));
  const media = raw._embedded?.["wp:featuredmedia"]?.[0];
  const sizes = media?.media_details?.sizes;
  const photo = (...names) =>
    webUrl(names.map((name) => sizes?.[name]?.source_url).find(Boolean) || media?.source_url);
  return {
    id,
    title,
    summary: repeats ? "" : summary,
    topic:
      TOPICS.find(
        ([category]) => Array.isArray(raw.categories) && raw.categories.includes(category),
      )?.[1] || "",
    author: plainText(raw.reader_revenue_schema?.author?.[0]?.name),
    published: new Date(published).toISOString(),
    url: webUrl(raw.link),
    photo: photo("npr-cds-wide", "large", "medium_large"),
    thumb: photo("newslist_thumb_2x", "medium_large"),
    alt: plainText(media?.alt_text),
    // Its writer can leave the band out: "@ | photo by …".
    credit: plainText(media?.caption?.rendered).replace(/^@?\s*\|\s*/, ""),
    words,
  };
}

// ---- What is said about one ------------------------------------------------

// The day it came out, by the station's calendar: "Today", "Yesterday",
// "Dec. 25".
export function storyDay(published, now = Date.now()) {
  const day = easternParts(new Date(published)).date;
  const today = easternParts(new Date(now)).date;
  if (day === today) return "Today";
  if (day === shiftDate(today, -1)) return "Yesterday";
  return shortDay(`${day}T12:00`, new Date(now));
}

// Its first paragraph, for a list, where it has no summary.
export function opening(words) {
  for (const [paragraph] of words.matchAll(/<p[\s>][\s\S]*?<\/p>/g)) {
    const text = plainText(paragraph);
    if (text) return text;
  }
  return "";
}

// The host who wrote it, if one of the station's did.
export const hostNamed = (name) => HOSTS.find((h) => foldName(h.name) === foldName(name)) || null;

// NPR's player for a World Cafe interview, usually a story's first part.
export const nprPlayer = (words) =>
  /https:\/\/www\.npr\.org\/player\/embed\/[\w/-]+/.exec(words)?.[0] || "";

// The World Cafe episode a story is about: the artist it is named for is in
// the headline, and it went up around then (one to two weeks before, as a
// rule). A roundup of the week names several, so it has none.
const AROUND_MS = 21 * 86400000;
const artistKey = (text) => nameKey(text.replace(/[’']s\b/g, ""));
export function episodeFor(story, episodes) {
  if (story.topic !== "World Cafe" || /^this week\b/i.test(story.title)) return null;
  const headline = ` ${artistKey(story.title)} `;
  const fits = (episode) => {
    const artist = artistKey(episode.title);
    const apart = Math.abs(Date.parse(episode.date) - Date.parse(story.published));
    return artist && headline.includes(` ${artist} `) && apart < AROUND_MS;
  };
  return episodes.find(fits) || null;
}

// ---- Loading ---------------------------------------------------------------

// Every story read so far, by id, so one opens without asking for it again.
const known = new Map();

async function readPage({ search, categories, before }) {
  const query = new URLSearchParams({
    ...FIELDS,
    per_page: PAGE_SIZE,
    orderby: "date",
    order: "desc",
    categories_exclude: LEFT_OUT,
    ...(search && { search }),
    ...(categories && { categories }),
    ...(before && { before }),
  });
  const response = await siteFetch(`${API}?${query}`);
  if (!response.ok) throw new Error(`Stories: HTTP ${response.status}`);
  const posts = await response.json();
  if (!Array.isArray(posts)) throw new Error("Stories: invalid response");
  const stories = uniqueById(posts.map(parseStory));
  if (posts.length && !stories.length) throw new Error("Stories: no usable posts");
  // Use the last valid raw timestamp, not the last displayed post.
  const last = posts.map((p) => Date.parse(`${p?.date_gmt}Z`)).findLast(Number.isFinite);
  const next =
    posts.length === PAGE_SIZE && Number.isFinite(last) ? new Date(last + 1000).toISOString() : "";
  // If the server repeats a full page (or its timestamp), do not keep
  // asking the same address as the listener scrolls. Keep the existing list.
  if (before && next && next >= before) throw new Error("Stories: page did not advance");
  for (const story of stories) known.set(story.id, story);
  return { stories, next };
}

// A fresh first page in front of what was read further down. With a gap
// between the two (the app was away for weeks), the page alone. Pure, so it
// can be tested.
export function joined(page, { stories, next }) {
  const end = page.stories.at(-1)?.published;
  if (!end || !stories.length || end > stories[0].published) return page;
  const merged = uniqueById([...page.stories, ...stories.filter((s) => s.published <= end)]);
  return merged.length > page.stories.length ? { stories: merged, next } : page;
}

// A list of stories, newest first: all of them, or those `ask` names: what a
// `search` finds, or one of the site's `categories`.
//   status      "loading" | "live" | "error" (the last try; the stories
//               there were stay)
//   next        where the next page starts ("" after the last)
//   adding      the next page is on its way
//   moreFailed  the next page couldn't be loaded
export function storyList(ask, { stories, next } = { stories: [], next: "" }) {
  const list = createStore({
    stories,
    next,
    status: "loading",
    adding: false,
    moreFailed: false,
  });
  let loading = null;
  let askedAt = 0;
  return {
    subscribe: list.subscribe,
    getSnapshot: list.getSnapshot,
    due: () => Date.now() - askedAt >= (list.getSnapshot().status === "live" ? STALE_MS : RETRY_MS),
    // Reads the first page (again). Gives it back, or nothing if it failed.
    load() {
      if (loading) return loading;
      if (!featureOn("stories")) return Promise.resolve();
      askedAt = Date.now();
      list.set((s) => ({ ...s, status: "loading" }));
      loading = readPage(ask).then(
        (page) => {
          list.set((s) => ({ ...s, ...joined(page, s), status: "live", moreFailed: false }));
          return page;
        },
        () => list.set((s) => ({ ...s, status: "error" })),
      );
      return loading.finally(() => (loading = null));
    },
    async more() {
      const { next: before, adding } = list.getSnapshot();
      if (!featureOn("stories") || !before || adding || loading) return;
      list.set((s) => ({ ...s, adding: true, moreFailed: false }));
      try {
        const page = await readPage({ ...ask, before });
        list.set((s) =>
          // Started over by a refresh meanwhile: this isn't its next page.
          s.next === before
            ? {
                ...s,
                stories: uniqueById([...s.stories, ...page.stories]),
                next: page.next,
              }
            : s,
        );
      } catch {
        list.set((s) => (s.next === before ? { ...s, moreFailed: true } : s));
      } finally {
        list.set((s) => ({ ...s, adding: false }));
      }
    },
  };
}

// The newest stories, shared by Listen, the Discover tab and a story's own
// page. The last ones read are kept, so they are there offline.
const CACHE_KEY = "xpn.stories.cache";
const kept = readJson(CACHE_KEY, null);
const keptStories = (Array.isArray(kept?.stories) ? kept.stories : []).filter(
  (s) =>
    s &&
    [s.id, s.title, s.published, s.words].every((v) => typeof v === "string" && v) &&
    Number.isFinite(Date.parse(s.published)),
);
for (const story of keptStories) known.set(story.id, story);
const newest = storyList({}, { stories: keptStories, next: String(kept?.next || "") });

// The rows of Discover › Read: the filters of xpn.org/read.
export const STORY_ROWS = [
  { title: "All stories", list: newest },
  { title: "WXPN Local", list: storyList({ categories: 89 }) },
  { title: "Free at Noon", list: storyList({ categories: 16534 }) },
  { title: "Concert reviews", list: storyList({ categories: 16862 }) },
];

async function refresh(list, force) {
  // Switched off by the station (features.js): nothing is fetched.
  if (!featureOn("stories") || !(force || list.due())) return;
  const page = await list.load();
  if (page && list === newest) writeJson(CACHE_KEY, page);
}
export const loadStories = ({ force = false } = {}) => refresh(newest, force);
export const loadStoryRows = ({ force = false } = {}) =>
  Promise.all(STORY_ROWS.map(({ list }) => refresh(list, force)));
// The stories as they stand (the tests read it; screens use the hooks).
export const getStories = newest.getSnapshot;

export function useStories() {
  useEveryShow(loadStories, []);
  return useSyncExternalStore(newest.subscribe, newest.getSnapshot);
}

// What xpn.org finds for the words typed, asked for once the typing stops:
// { list, state }, or null while there is nothing to search for.
const TYPING_MS = 350;
export function useStorySearch(query) {
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setAsked(query), TYPING_MS);
    return () => clearTimeout(timer);
  }, [query]);
  const list = useMemo(() => (asked ? storyList({ search: asked }) : newest), [asked]);
  useEffect(() => {
    if (list !== newest) list.load();
  }, [list]);
  const state = useSyncExternalStore(list.subscribe, list.getSnapshot);
  return query && list !== newest ? { list, state } : null;
}

// One story by its id: at once when a list or Favorites has it, else asked
// for. { story, failed ("gone" from xpn.org, or "unanswered"), retry }.
export function useStory(id) {
  const find = () => ({ id, story: known.get(id) || getFavorite("stories", { id }), failed: "" });
  const [state, setState] = useState(find);
  if (state.id !== id) setState(find);
  const { story, failed } = state;
  useEffect(() => {
    if (!id || story || failed) return;
    const controller = new AbortController();
    const settle = (next) => controller.signal.aborted || setState({ id, story: null, ...next });
    siteFetch(`${API}/${id}?${new URLSearchParams(FIELDS)}`, controller.signal)
      .then(async (response) => {
        const found = response.ok && parseStory(await response.json());
        if (found && !controller.signal.aborted) {
          known.set(found.id, found);
          settle({ story: found, failed: "" });
        } else settle({ failed: response.status === 404 ? "gone" : "unanswered" });
      })
      .catch(() => settle({ failed: "unanswered" }));
    return () => controller.abort();
  }, [id, story, failed]);
  return { story, failed, retry: () => setState({ id, story: null, failed: "" }) };
}
