import { useSyncExternalStore } from "react";
import { createLocalStore, createStore, readJson, useLocalStore, writeJson } from "./storage.js";
import { webUrl } from "./text.js";
import { SHOWS } from "./catalog.js";
import { STREAMS } from "./streams.js";
import { calendarDay } from "./time.js";
import { track } from "./analytics.js";
import { showToast } from "./toast.js";

// Songs have no feed id, so artist + title is the identity. Letters and digits
// from any script count, so "봄날" and "작은 것들을 위한 시" by the same artist
// stay distinct; accents are folded, so "Beyoncé" and "Beyonce" match.
const idPart = (text) =>
  String(text || "")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
// Artist and title are kept apart by "--", which neither can hold (each is
// letters and digits with single hyphens between), so "A-B" singing "C" and
// "A" singing "B-C" are two songs.
export function songId(song) {
  const artist = idPart(song.artist);
  const title = idPart(song.title);
  return artist || title ? `${artist}--${title}` : "";
}

const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value.trim() !== "";

// --- What each saved item may hold ---------------------------------------
// Every field a screen reads, of the type it expects. Saved items come back
// from the device, where another version or a hand edit may have left
// anything; each is rebuilt from these rules (unknown fields dropped,
// damaged optional ones emptied), or dropped when what identifies it is
// missing, so nothing stored can break a screen.

const text = (value, max = 600) => (typeof value === "string" ? value.slice(0, max) : "");
const texts = (value) =>
  Array.isArray(value) ? value.filter((v) => typeof v === "string").slice(0, 50) : [];
const number = (value) => (Number.isFinite(value) ? value : null);
const savedAt = (value) => (Number.isFinite(value) ? value : 0);
const when = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : "";
// A web address, or a path to one of the app's own images ("/shows/x.jpg").
const image = (value) =>
  webUrl(value, { http: true }) ||
  (typeof value === "string" && /^\/?[\w-]+(\/[\w.-]+)+$/.test(value) ? value : "");
const link = (value) => webUrl(value, { http: true });
const clock = (value) => (typeof value === "string" && /^\d{2}:\d{2}$/.test(value) ? value : "");

const SCHEMA = {
  songs: (i) =>
    isText(i.title) &&
    isText(i.artist) && {
      title: text(i.title, 300),
      artist: text(i.artist, 300),
      ...(SHOWS[i.show] && { show: i.show }),
      album: text(i.album, 300),
      img: image(i.img),
      date: calendarDay(i.date),
      time: clock(i.time),
      // The station it was heard on and the moment it played, where known:
      // sharing it names the one, and the archive finds it by the other.
      ...(Object.hasOwn(STREAMS, i.streamId) && { streamId: i.streamId }),
      ...(Number.isFinite(i.at) && { at: i.at }),
    },
  shows: (i) =>
    isText(i.id) &&
    isText(i.name) && {
      id: i.id,
      name: text(i.name, 200),
      host: text(i.host, 200),
      img: image(i.img),
      desc: text(i.desc, 2000),
      page: link(i.page),
      times: texts(i.times),
      ...(isObject(i.tint) && typeof i.tint.light === "string" && typeof i.tint.dark === "string"
        ? { tint: { light: i.tint.light, dark: i.tint.dark } }
        : {}),
    },
  // `audio` is a podcast's own link; an xpn.org broadcast has none to keep
  // (archive.js, findAudio).
  episodes: (i) =>
    isText(i.id) &&
    isText(i.title) && {
      id: i.id,
      show: text(i.show, 100),
      showName: text(i.showName, 200),
      title: text(i.title, 300),
      date: when(i.date),
      duration: number(i.duration),
      audio: webUrl(i.audio),
      image: image(i.image),
      summary: text(i.summary, 1000),
      page: link(i.page),
      aired: text(i.aired, 40),
      feature: text(i.feature, 200),
    },
  concerts: (i) =>
    isText(i.id) &&
    isText(i.artist) &&
    calendarDay(i.date) && {
      id: i.id,
      artist: text(i.artist, 300),
      date: i.date,
      time: clock(i.time),
      endTime: clock(i.endTime),
      venue: text(i.venue, 200),
      city: text(i.city, 100),
      region: text(i.region, 100),
      regions: texts(i.regions),
      age: text(i.age, 40),
      xpnWelcomes: i.xpnWelcomes === true,
      freeAtNoon: i.freeAtNoon === true,
      ticketUrl: link(i.ticketUrl),
      pageUrl: link(i.pageUrl),
      image: link(i.image),
    },
  videos: (i) =>
    typeof i.id === "string" &&
    /^(?:\d+|yt:[\w-]{11})$/.test(i.id) &&
    isText(i.name) && {
      id: i.id,
      ...(/^yt:[\w-]{11}$/.test(i.id)
        ? {
            provider: "youtube",
            youtubeId: i.id.slice(3),
            channel: i.channel === "worldcafe" ? "worldcafe" : "wxpn",
          }
        : {}),
      name: text(i.name, 300),
      artist: text(i.artist, 300),
      detail: text(i.detail, 300),
      poster: link(i.poster),
      duration: number(i.duration),
      published: when(i.published),
      tags: texts(i.tags),
    },
  // With all its words, so a saved story can be read without signal.
  // shortcut: kept here, in localStorage, which holds a few hundred of them
  // (STORY_SPARE); to IndexedDB if listeners come to save more.
  stories: (i) =>
    typeof i.id === "string" &&
    /^\d+$/.test(i.id) &&
    isText(i.title) &&
    isText(i.words) && {
      id: i.id,
      title: text(i.title),
      summary: text(i.summary),
      topic: text(i.topic, 40),
      author: text(i.author, 200),
      published: when(i.published),
      url: link(i.url),
      photo: link(i.photo),
      thumb: link(i.thumb),
      alt: text(i.alt),
      credit: text(i.credit),
      words: text(i.words, 200000),
    },
};
const FAVORITE_TYPES = Object.keys(SCHEMA);

const keyFor = (type, item) => (type === "songs" ? songId(item) : item.id);

// One saved item as the rules allow it, or null. An item that needs no
// repair comes back as the same object.
const checked = new WeakSet();
function cleanItem(type, item) {
  if (!isObject(item)) return null;
  if (checked.has(item)) return item;
  const fields = SCHEMA[type](item);
  if (!fields) return null;
  const clean = { ...fields, savedAt: savedAt(item.savedAt) };
  const id = keyFor(type, clean);
  if (!id) return null;
  clean.id = id;
  const same =
    Object.keys(item).length === Object.keys(clean).length &&
    JSON.stringify(item) ===
      JSON.stringify(Object.fromEntries(Object.keys(item).map((k) => [k, clean[k]])));
  const result = same ? item : clean;
  checked.add(result);
  return result;
}

// Repairs a bucket. A bucket that needs no repair comes back as the same
// object, so saving a song doesn't hand every list of shows, episodes and
// concerts a new object (and re-render it).
function cleanBucket(type, bucket) {
  if (!isObject(bucket)) return {};
  const clean = {};
  let changed = false;
  for (const [key, item] of Object.entries(bucket)) {
    const repaired = cleanItem(type, item);
    if (!repaired) {
      changed = true;
      continue;
    }
    if (repaired !== item || repaired.id !== key) changed = true;
    clean[repaired.id] = repaired;
  }
  return changed ? clean : bucket;
}

const FAVORITES_KEY = "xpn.favorites.v1";
const favoritesStore = createLocalStore(FAVORITES_KEY, {}, (value) =>
  Object.fromEntries(FAVORITE_TYPES.map((type) => [type, cleanBucket(type, value?.[type])])),
);
// Whatever was repaired on reading is saved at once, so a damaged record
// doesn't linger on the device. Nothing is written when nothing was stored:
// empty lists saved at launch would stop the phone's copy being put back
// (kept-storage.js) the next time the app starts.
const storedFavorites = readJson(FAVORITES_KEY, null);
if (
  storedFavorites !== null &&
  JSON.stringify(storedFavorites) !== JSON.stringify(favoritesStore.getSnapshot())
) {
  writeJson(FAVORITES_KEY, favoritesStore.getSnapshot());
}

const newestSaved = (bucket) => Object.values(bucket).sort((a, b) => b.savedAt - a.savedAt);

// For modules outside React: saved songs, newest first.
export const subscribeFavorites = favoritesStore.subscribe;
export const getSavedSongs = () => newestSaved(favoritesStore.getSnapshot().songs);

// Saved items of one type, newest first. (The React Compiler keeps the list
// the same object until the bucket changes.)
export function useFavoriteItems(type) {
  return newestSaved(useLocalStore(favoritesStore)[type]);
}

// Whether one item is saved. Subscribes to a boolean, so a heart button only
// re-renders when its own item changes, not when anything else is saved.
export function useIsFavorite(type, item) {
  const id = keyFor(type, item);
  return useSyncExternalStore(favoritesStore.subscribe, () =>
    Boolean(id && favoritesStore.getSnapshot()[type][id]),
  );
}

// The kind of item Favorites is asked to open at (a notice's View), as a new
// object each time; its screen turns to that list (LibraryScreen).
const askedStore = createStore(null);
export const askForSaved = (type) => askedStore.set({ type });
export const useAskedForSaved = () =>
  useSyncExternalStore(askedStore.subscribe, askedStore.getSnapshot);

// The saved record for an item, if any (to put it back after an undo).
export const getFavorite = (type, item) =>
  favoritesStore.getSnapshot()[type][keyFor(type, item)] || null;

// Stories are long, so one is saved only while this many characters stay free
// for everything else: hundreds of songs, shows and concerts.
const STORY_SPARE = 250000;

// Adds a record, or says there is no room for it. Gives back whether it was
// added.
function add(type, record, spare) {
  const added = favoritesStore.keep(
    (current) => ({ ...current, [type]: { ...current[type], [record.id]: record } }),
    spare,
  );
  if (!added) {
    showToast({
      title: "Not saved",
      text: "Favorites is full. Remove a saved story to make room.",
    });
  }
  return added;
}

// Puts a removed record back exactly as it was, in its old place in the list.
export function restoreFavorite(type, record) {
  if (!record?.id) return;
  add(type, record);
}

// Saves an item, or removes it if it is saved. Gives back false when there was
// no room to save it.
export function toggleFavorite(type, item) {
  const id = keyFor(type, item);
  if (!id) return false;
  if (favoritesStore.getSnapshot()[type][id]) {
    favoritesStore.set((current) => {
      const bucket = { ...current[type] };
      delete bucket[id];
      return { ...current, [type]: bucket };
    });
    track("unsave", { item_type: type });
    return true;
  }
  const spare = type === "stories" ? STORY_SPARE : 0;
  const added = add(type, { ...item, id, savedAt: Date.now() }, spare);
  if (added) track("save", { item_type: type });
  return added;
}
