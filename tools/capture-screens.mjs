// Retakes screenshots for the screens page (design/screens) from the built
// app: phone size, light and dark, at the moment the page shows (a Tuesday
// afternoon in October, World Cafe on the air), with the same song on the
// air and the same saved songs as the other shots. Writes PNGs to
// screens-out/; the Screens workflow (.github/workflows/screens.yml) runs
// it and publishes them, and they go into design/screens/img as WebP.
// Phones are the app as it is on an iPhone 18 Pro (Google Play's, on an
// Android phone), whose own bars are drawn over it (device-bars.mjs).
// Nothing here ships in the app.
//
//   node tools/capture-screens.mjs [shot ...]   (every shot when none named)
//
// Needs the app built as the preview is (VITE_SHOW_SAMPLES=true) and served
// at SCREENS_BASE_URL, and Playwright's Chromium. Songs' artwork comes from
// Apple's catalog and the concert calendar is xpn.org's own for that week,
// both read live. The videos are the collections as fetch-video-fixtures.mjs
// saved them (the screens-fixtures branch, checked out at SCREENS_FIXTURES);
// the archive is that week's broadcasts, written here; everything else the
// app would fetch is answered here too.
import { chromium, webkit } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { DEVICES as HARDWARE, drawBars, runAs } from "./device-bars.mjs";
import { slug, songArt } from "./song-art.mjs";

const BASE = process.env.SCREENS_BASE_URL || "http://127.0.0.1:4173/";
const OUT = process.env.SCREENS_OUT || "screens-out";
const NOW = new Date("2026-10-20T15:02:00-04:00");
const WEEK = { from: "2026-10-20" };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const SILENCE = await readFile(new URL("../tests/e2e/fixtures/silence.mp3", import.meta.url));

// The song on the air, then the rest of the saved songs, newest first.
const SONGS = [
  { title: "Motion Sickness", artist: "Phoebe Bridgers", album: "Stranger in the Alps" },
  { title: "Billy Came Back", artist: "This is Lorelei", album: "Holo Boy" },
  { title: "I Don't Have the Heart", artist: "Sharp Pins", album: "Radio DDR" },
  { title: "Just One of the Guys", artist: "Jenny Lewis", album: "The Voyager" },
  { title: "Cut Your Hair", artist: "Pavement", album: "Crooked Rain, Crooked Rain" },
];
const [ON_AIR] = SONGS;
// Earlier on the playlist, not saved: enough songs for Recently played to
// fill its column beside the song on a laptop or an iPad.
const PLAYED = [
  ...SONGS,
  { title: "Right Back to It", artist: "Waxahatchee", album: "Tigers Blood" },
  { title: "Vampire Empire", artist: "Big Thief", album: "Vampire Empire" },
  { title: "Chaise Longue", artist: "Wet Leg", album: "Wet Leg" },
  { title: "Space Song", artist: "Beach House", album: "Depression Cherry" },
  { title: "Not Strong Enough", artist: "boygenius", album: "the record" },
  { title: "Under the Pressure", artist: "The War on Drugs", album: "Lost in the Dream" },
  { title: "Dreams Tonite", artist: "Alvvays", album: "Antisocialites" },
  { title: "Pretty Pimpin", artist: "Kurt Vile", album: "b'lieve i'm goin down..." },
  { title: "Seventeen", artist: "Sharon Van Etten", album: "Remind Me Tomorrow" },
  { title: "Fade Into You", artist: "Mazzy Star", album: "So Tonight That I Might See" },
  { title: "Shut Up Kiss Me", artist: "Angel Olsen", album: "MY WOMAN" },
  { title: "Hard Drive", artist: "Cassandra Jenkins", album: "An Overview on Phenomenal Nature" },
  { title: "Bags", artist: "Clairo", album: "Immunity" },
];
// Where the app is told each song's artwork is; answered from ART below.
const artUrl = (song) => `https://i.scdn.co/image/screens-${slug(song.title)}`;

// That week on xpn.org's concert calendar, every page (none offline), or
// the events in SCREENS_CONCERTS (a JSON file, for working offline). The
// station takes past events down, so once that week is gone the fullest of
// the next four stands in, moved onto that week's days: from the same day of
// the week, so its weekend stays one, and without a holiday's own shows.
const HOLIDAY =
  /new year|\bnye\b|christmas|x-?mas|holiday|hanukkah|halloween|thanksgiving|valentine|st\.? patrick/i;
async function concerts() {
  if (process.env.SCREENS_CONCERTS) {
    return JSON.parse(await readFile(process.env.SCREENS_CONCERTS, "utf8"));
  }
  const events = await calendarWeek(WEEK.from);
  if (events.length) return events;
  const day = (days, date) => new Date(date + days * DAY_MS);
  const today = Date.now();
  const wait = (day(0, Date.parse(WEEK.from)).getUTCDay() - day(0, today).getUTCDay() + 7) % 7;
  const weeks = await Promise.all(
    [0, 7, 14, 21].map(async (later) => {
      const from = day(wait + later, today)
        .toISOString()
        .slice(0, 10);
      return (await calendarWeek(from))
        .filter((e) => !HOLIDAY.test(e.title))
        .map((e) => movedTo(e, from, WEEK.from));
    }),
  );
  return weeks.reduce((fullest, week) => (week.length > fullest.length ? week : fullest));
}

// An event moved by the days between two dates, in every date it carries.
const DAY_MS = 86400000;
function movedTo(event, from, to) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
  const shift = (text) => {
    const date = String(text || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return text;
    return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10) + text.slice(10);
  };
  const moved = { ...event };
  for (const key of ["start_date", "end_date", "utc_start_date", "utc_end_date"]) {
    if (moved[key]) moved[key] = shift(moved[key]);
  }
  for (const key of ["start_date_details", "end_date_details"]) {
    const d = moved[key];
    if (!d?.year) continue;
    const [year, month, day] = shift(`${d.year}-${d.month}-${d.day}`).split("-");
    moved[key] = { ...d, year, month, day };
  }
  return moved;
}

// Six days of xpn.org's concert calendar from a date, every page.
async function calendarWeek(from) {
  const to = new Date(Date.parse(from) + 5 * DAY_MS).toISOString().slice(0, 10);
  const events = [];
  for (let page = 1; page <= 10; page++) {
    const params = new URLSearchParams({
      per_page: "50",
      start_date: from,
      end_date: `${to} 23:59:59`,
      page: String(page),
    });
    const response = await fetch(`https://xpn.org/wp-json/tribe/events/v1/events?${params}`).catch(
      () => null,
    );
    if (!response?.ok) break;
    const data = await response.json();
    events.push(...(data.events || []));
    if (page >= Number(data.total_pages || 1)) break;
  }
  return events;
}

// Eastern wall-clock time as the station's playlist writes it.
const easternStamp = (date) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/New_York",
    dateStyle: "short",
    timeStyle: "medium",
  }).format(date);
// The moment the shot being taken shows (at, below); the playlist follows it.
let shown = NOW;
const minutesAgo = (n) => new Date(shown.getTime() - n * 60000);

// The station's playlist: the song on air two minutes ago, then the rest.
const playlist = () =>
  PLAYED.map((song, i) => ({
    artist: song.artist,
    song: song.title,
    album: song.album,
    image: artUrl(song),
    timeslice: easternStamp(minutesAgo(2 + i * 4)),
  }));

// The xpn.org archive that week, as each show's page lists its broadcasts
// (archive.js, parseArchivePage): dated ones by the day they aired, World
// Cafe's by who they feature.
const ARCHIVE = {
  "sleepy-hollow": {
    name: "Sleepy Hollow",
    show: "sleepyhollow",
    dates: [
      "10.18",
      "10.17",
      "10.11",
      "10.10",
      "10.04",
      "10.03",
      "09.27",
      "09.26",
      "09.20",
      "09.19",
    ],
  },
  "land-of-the-lost": {
    name: "Land of the Lost",
    show: "landlost",
    dates: ["10.16", "10.09", "09.25", "09.18", "09.11", "09.04", "08.28", "08.21", "08.14"],
  },
  "funky-friday": {
    name: "Funky Friday",
    show: "funky",
    dates: ["10.16", "10.09", "10.02", "09.25", "09.18"],
  },
  "world-cafe": {
    name: "World Cafe",
    show: "worldcafe",
    features: [
      ["Waxahatchee in the studio", "1014"],
      ["Friko", "1008"],
      ["Julia Jacklin", "0930"],
    ],
  },
};
const archiveTracks = (slug) => {
  const { name, show, dates = [], features = [] } = ARCHIVE[slug];
  return [
    ...dates.map((day) => ({
      title: `${name} - ${day}.2026`,
      stamp: `2026${day.replace(".", "")}`,
    })),
    ...features.map(([who, day]) => ({ title: `${who} on ${name}`, stamp: `2026${day}` })),
  ].map((track) => ({ ...track, guid: `screens-${show}-${track.stamp}` }));
};
const AUDIO = "https://xpn.org/wp-content/uploads/archive/";
const archivePage = (slug) =>
  archiveTracks(slug)
    .map(
      ({ title, stamp, guid }) =>
        `<div data-track-url="${AUDIO}${stamp}060000_${slug}.mp3"` +
        ` data-track-title="${title}" data-track-guid="${guid}"></div>`,
    )
    .join("\n");
// Every broadcast's file: silence as an MP3, one silent frame (MPEG-2.5 layer
// III, 8 kHz mono at 8 kbps: 72 bytes, 72 ms) over and over, 3 hr 52 min long,
// so an episode plays and tells its length as a broadcast's file would.
const silentFrame = Buffer.alloc(72);
silentFrame.set([0xff, 0xe3, 0x18, 0xc0]);
const EPISODE_AUDIO = Buffer.concat(Array(193330).fill(silentFrame));

// The video collections, and each video's thumbnail, from SCREENS_FIXTURES
// (null without them: the video shots are then skipped).
const FIXTURES = process.env.SCREENS_FIXTURES || "screens-fixtures";
const VIDEOS = await readFile(`${FIXTURES}/videos.json`, "utf8")
  .then(JSON.parse)
  .catch(() => null);
const POSTERS = "https://cf-images.us-east-1.prod.boltdns.net/screens/";
const withPoster = (video) => ({ ...video, poster: `${POSTERS}${video.id}.jpg` });
const videoById = (id) =>
  withPoster(
    Object.values(VIDEOS || {})
      .flat()
      .find((video) => video.id === id) || { id },
  );
// A saved video as Favorites keeps it (videos.js, savedVideoItem).
const savedVideo = (id, savedAt) => {
  const video = videoById(id);
  const artist = video.custom_fields?.artist_performer || "";
  const detail = video.name
    .slice(artist.length)
    .replace(/^\s*(?:[-–—:|]|on\b)\s*/i, "")
    .replace(/\s*\|\s*/g, " · ");
  return {
    id,
    name: video.name,
    artist,
    detail,
    poster: video.poster,
    duration: Math.round(video.duration / 1000),
    published: video.published_at || "",
    tags: video.tags || [],
    savedAt,
  };
};
// A saved episode as Favorites keeps it.
const savedEpisode = (slug, index, title, extra) => ({
  id: archiveTracks(slug)[index].guid,
  show: ARCHIVE[slug].show,
  showName: ARCHIVE[slug].name,
  title,
  image: `/shows/${ARCHIVE[slug].show}.jpg`,
  ...extra,
});

// What's saved, as Favorites keeps it (favorites.js): the songs; World Cafe,
// followed; two Funky Friday broadcasts and a World Cafe session; three
// videos.
const favorites = () => ({
  shows: { worldcafe: { id: "worldcafe", name: "World Cafe", savedAt: +minutesAgo(90) } },
  episodes: Object.fromEntries(
    [
      savedEpisode("funky-friday", 0, "Friday, October 16", {
        date: "2026-10-16T20:00:00.000Z",
        aired: "4pm–7pm",
        savedAt: +minutesAgo(30),
      }),
      savedEpisode("funky-friday", 1, "Friday, October 9", {
        date: "2026-10-09T20:00:00.000Z",
        aired: "4pm–7pm",
        savedAt: +minutesAgo(31),
      }),
      savedEpisode("world-cafe", 0, "Waxahatchee in the studio", {
        date: "2026-10-14T18:00:00.000Z",
        duration: 3420,
        savedAt: +minutesAgo(60),
      }),
    ].map((episode) => [episode.id, episode]),
  ),
  videos: Object.fromEntries(
    ["6405196152112", "6405626990112", "6405198430112"].map((id, i) => [
      id,
      savedVideo(id, +minutesAgo(40 + i)),
    ]),
  ),
  songs: Object.fromEntries(
    SONGS.map((song, i) => {
      const [date, time] = easternStamp(minutesAgo(2 + i * 4)).split(" ");
      const id = slug(`${song.artist} ${song.title}`);
      return [
        id,
        { ...song, id, img: artUrl(song), date, time: time.slice(0, 5), savedAt: +minutesAgo(i) },
      ];
    }),
  ),
});

const json = (route, body) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: CORS,
    body: JSON.stringify(body),
  });

// Fonts in, artwork colors worked out, nothing still loading or moving.
async function settle(page) {
  await page.evaluate(() => globalThis.document.fonts.ready);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page
    .locator(".player-bar[data-tinted]")
    .waitFor({ timeout: 5000 })
    .catch(() => {});
  await page.waitForTimeout(800);
}
const scrollToEnd = async (page) => {
  await page.evaluate(() =>
    globalThis.scrollTo(0, globalThis.document.documentElement.scrollHeight),
  );
  await page.waitForTimeout(600);
};
// Scrolls whatever holds `locator` (the page, or a sheet) to put it near
// the top, under the sheet's heading or an iPhone's status bar.
const scrollToTop = async (page, locator, gap = 96) => {
  await locator.evaluate((el, gap) => {
    el.scrollIntoView({ block: "start" });
    let box = el.parentElement;
    while (
      box &&
      !(
        box.scrollHeight > box.clientHeight &&
        /auto|scroll/.test(globalThis.getComputedStyle(box).overflowY)
      )
    )
      box = box.parentElement;
    const page = globalThis.document.scrollingElement;
    const bar = box ? 0 : parseFloat(page.style.getPropertyValue("--safe-area-inset-top")) || 0;
    (box || page).scrollBy(0, -gap - bar);
  }, gap);
  await page.waitForTimeout(600);
};
// Shows › Archive, its broadcasts listed.
const openArchive = async (page) => {
  await page.goto(`${BASE}#/shows`);
  await page.getByLabel("Browse shows").getByRole("button", { name: "Archive" }).click();
  await page.locator(".archive-row button.archive-open").first().waitFor({ timeout: 10000 });
};
// An episode playing: its row tapped, then the mini player showing it.
const playEpisodeRow = async (page, index) => {
  await page.locator(".archive-row button.archive-open").nth(index).click();
  await page
    .locator('.player-bar[data-source="episode"][data-playing]')
    .waitFor({ timeout: 10000 });
  await page.waitForTimeout(2500);
};
// The mini player opened into the full one, over the page.
const openFullPlayer = async (page) => {
  await page.locator(".player-bar .player-track").click();
  await page.locator(".full-player[open]").waitFor();
  await page.waitForTimeout(1200);
};
const needVideos = () => {
  if (!VIDEOS) throw new Error(`no video fixtures in ${FIXTURES}`);
};
// Discover › Watch, its collections loaded.
const openVideos = async (page) => {
  needVideos();
  await page.goto(`${BASE}#/videos`);
  await page.locator(".video-card img").first().waitFor({ timeout: 10000 });
};
const favoritesTab = async (page, tab) => {
  await page.goto(`${BASE}#/favorites`);
  await page.getByLabel("Favorites category").getByRole("button", { name: tab }).click();
};

// The station playing, as the mini player shows it (its key reads Pause).
// Audio doesn't always start in a headless browser: then the shot shows the
// station paused, and the notes say so.
async function playStation(page) {
  try {
    await page.locator(".player-bar .player-play").click({ timeout: 5000 });
    await page.locator('.player-bar .player-play[aria-label^="Pause"]').waitFor({ timeout: 10000 });
  } catch {
    note("The station didn't start playing; that shot shows it paused.");
  }
}

// Listen with the station playing, from its own Listen live key (the mini
// player steps aside on Listen). The event alone: Playwright's own click
// scrolls the page first, to clear the bars, where a finger wouldn't.
async function playFromListen(page) {
  try {
    await page.locator(".hero-play").dispatchEvent("click", {}, { timeout: 5000 });
    await page.locator('.player-bar .player-play[aria-label^="Pause"]').waitFor({
      state: "attached",
      timeout: 10000,
    });
  } catch {
    note("The station didn't start playing; that shot shows it paused.");
  }
}

// The moment a shot shows, for the page about to load: the shots' own, or
// another one.
const at = (page, when) => {
  shown = new Date(when);
  return page.clock.setFixedTime(shown);
};
// Something stored on the device before the page loads (after the shots'
// own favorites and theme).
const stored = (page, key, value) =>
  page.addInitScript(
    ([key, value]) => globalThis.localStorage.setItem(key, JSON.stringify(value)),
    [key, value],
  );
// Listen, its song and artwork shown.
const openListen = async (page) => {
  await page.goto(`${BASE}#/listen`);
  await page.locator(".now-art").first().waitFor({ timeout: 10000 });
};
const openConcerts = async (page) => {
  await page.goto(`${BASE}#/concerts`);
  await page.locator(".concert-row").first().waitFor({ timeout: 20000 });
};
// Settings, at one panel's heading.
const settingsAt = async (page, heading) => {
  await page.goto(`${BASE}#/settings`);
  const h = page.getByRole("heading", { name: heading });
  await h.waitFor();
  await settle(page);
  await scrollToTop(page, h, 24);
};
// A notice gone by the time a shot is taken would leave it out: the shot is
// taken while one shows.
const waitForToast = (page) => page.locator(".toast").first().waitFor({ timeout: 10000 });
// The first-launch welcome, at step `n` (1 or 2).
const welcomeAt = async (page, n) => {
  await page.addInitScript(() => globalThis.localStorage.removeItem("xpn.onboarded"));
  await stored(page, "xpn.favorites.v1", {});
  await page.goto(`${BASE}#/listen`);
  const dialog = page.locator(".welcome");
  await dialog.waitFor({ timeout: 10000 });
  for (const name of ["World Cafe", "Funky Friday"]) {
    await dialog
      .getByRole("button", { name: new RegExp(name) })
      .first()
      .click();
  }
  if (n === 2) await dialog.getByRole("button", { name: "Next" }).click();
  // From the top: the presses may have scrolled it.
  await dialog.evaluate((el) => el.closest("dialog").scrollTo(0, 0));
  await settle(page);
};
// A video's watch page, its player in the app's frame.
const WIGGLES = "6406083303112";
const openWatch = async (page) => {
  await openVideos(page);
  await page.evaluate((id) => (globalThis.location.hash = `#/videos/video/${id}`), WIGGLES);
  await page.locator(".watch-title").waitFor({ timeout: 10000 });
  await page.waitForTimeout(4000);
};
// Free at Noon: Dawes, live (the sample station update, a Friday noon).
const LIVE_NOW = "2026-10-23T12:20:00-04:00";

// The alarm ringing in the store's shots: a Tuesday morning at 7.
const WAKE = "2026-10-20T07:00:00-04:00";

// Each shot: how to get there. Named as on the screens page (data-shot).
// "store-" (App Store), "ipad-" and "play-" (Google Play) shots are the raw
// screens for the store listings (tools/store-shots.mjs frames them), light
// only.
const SHOTS = {
  "store-listen": async (page) => {
    await page.goto(`${BASE}#/listen`);
    await page.locator(".now-art img").first().waitFor({ timeout: 10000 });
    await settle(page);
  },
  "store-sheet": async (page) => {
    needVideos();
    await page.goto(`${BASE}#/shows/show/worldcafe`);
    await page
      .getByRole("dialog", { name: "World Cafe" })
      .locator(".video-card img")
      .first()
      .waitFor();
    await settle(page);
  },
  "store-favorites": async (page) => {
    await page.goto(`${BASE}#/favorites`);
    await page.locator(".saved-songs .track-row").first().waitFor();
    await settle(page);
    await playStation(page);
    await page.waitForTimeout(400);
  },
  "store-videos": async (page) => {
    await openVideos(page);
    await settle(page);
  },
  "store-concerts": async (page) => {
    await page.goto(`${BASE}#/concerts`);
    await page.locator(".concert-row").first().waitFor({ timeout: 20000 });
    await settle(page);
  },
  // The radio alarm ringing: set for the minute the shot is taken at, so the
  // app's own check (every 15 seconds in a browser) rings it.
  "store-alarm": async (page) => {
    await at(page, WAKE);
    await stored(page, "xpn.alarm.v1", { ...ALARM_NOW, time: "07:00" });
    await page.goto(`${BASE}#/listen`);
    await page.locator(".alarm-banner").waitFor({ timeout: 25000 });
    await settle(page);
  },
  // Favorites › Songs, with the station playing.
  "phone-favorites": async (page) => {
    await page.goto(`${BASE}#/favorites`);
    await page.locator(".saved-songs .track-row").first().waitFor();
    await settle(page);
    await playStation(page);
    await page.waitForTimeout(400);
  },
  // Concerts' Filters sheet, a region chosen (over the WXPN Welcomes view).
  "phone-concert-filters": async (page) => {
    await page.goto(`${BASE}#/concerts`);
    await page.locator(".concert-row").first().waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: "WXPN Welcomes", exact: true }).click();
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page.getByRole("button", { name: "Philadelphia Area", exact: true }).click();
    await settle(page);
  },
  // Settings, scrolled to the end: the social accounts and the links under them.
  "phone-stay-connected": async (page) => {
    await page.goto(`${BASE}#/settings`);
    await page.getByRole("heading", { name: "Follow and support" }).waitFor();
    await settle(page);
    await scrollToEnd(page);
  },
  // Concerts, scrolled to the end of the week's listings.
  "phone-concerts-end": async (page) => {
    await page.goto(`${BASE}#/concerts`);
    await page.locator(".concert-row").first().waitFor({ timeout: 20000 });
    await settle(page);
    await scrollToEnd(page);
  },
  // Shows › Archive: each show's latest broadcasts.
  "phone-archive": async (page) => {
    await openArchive(page);
    await settle(page);
  },
  // The newest broadcast playing from its row, in the mini player too.
  "phone-episode-bar": async (page) => {
    await openArchive(page);
    await playEpisodeRow(page, 0);
    await settle(page);
  },
  // World Cafe's sheet, from the top.
  "phone-sheet": async (page) => {
    needVideos();
    await page.goto(`${BASE}#/shows/show/worldcafe`);
    await page
      .getByRole("dialog", { name: "World Cafe" })
      .locator(".video-card img")
      .first()
      .waitFor();
    await settle(page);
  },
  // World Cafe's sheet at its videos.
  "phone-sheet-videos": async (page) => {
    needVideos();
    await page.goto(`${BASE}#/shows/show/worldcafe`);
    const sheet = page.getByRole("dialog", { name: "World Cafe" });
    await sheet.locator(".video-card img").first().waitFor();
    await settle(page);
    await scrollToTop(page, sheet.getByRole("heading", { name: "Videos" }));
  },
  // Videos: the newest large, then the first of the rows.
  "phone-videos": async (page) => {
    await openVideos(page);
    await settle(page);
  },
  // Videos, scrolled to the rows under the newest.
  "phone-videos-list": async (page) => {
    await openVideos(page);
    await settle(page);
    await scrollToTop(page, page.locator(".video-hero .video-text"), 120);
  },
  // Favorites › Shows: World Cafe followed, Funky Friday's saved broadcasts.
  "phone-fav-shows": async (page) => {
    await favoritesTab(page, "Shows");
    await page.locator(".saved-shows .archive-row").first().waitFor();
    await settle(page);
  },
  // Favorites › Videos.
  "phone-fav-videos": async (page) => {
    needVideos();
    await favoritesTab(page, "Videos");
    await page.locator(".saved-videos .video-card img").first().waitFor();
    await settle(page);
  },
  // First launch: the two steps of the welcome.
  "phone-welcome": (page) => welcomeAt(page, 1),
  "phone-welcome2": (page) => welcomeAt(page, 2),
  // Listen, ready to play.
  "phone-listen": async (page) => {
    await openListen(page);
    await settle(page);
  },
  // Listen while Free at Noon is on: its On air band.
  "phone-live": async (page) => {
    await at(page, LIVE_NOW);
    await openListen(page);
    await settle(page);
  },
  // The song's sheet, from the "…" on Listen.
  "phone-songmenu": async (page) => {
    await openListen(page);
    await settle(page);
    await page
      .getByRole("button", { name: `More for ${ON_AIR.title}` })
      .first()
      .click();
    await page.locator(".hold-menu:popover-open").waitFor();
    await page.waitForTimeout(500);
  },
  // A show reminder, in the app: World Cafe in five minutes.
  "phone-reminder": async (page) => {
    await at(page, "2026-10-20T13:55:20-04:00");
    await stored(page, "xpn.reminders", { enabled: true, lead: 5 });
    await openListen(page);
    await waitForToast(page);
    await page.waitForTimeout(600);
  },
  // The sleep timer's choices, the station playing.
  "phone-sleep": async (page) => {
    await openListen(page);
    await playFromListen(page);
    await settle(page);
    await page.locator(".sleep-button").click({ timeout: 5000 });
    await page.locator(".sleep-menu:popover-open").waitFor();
    await page.waitForTimeout(500);
  },
  // Listen, at Recently played.
  "phone-recent": async (page) => {
    await openListen(page);
    await settle(page);
    await scrollToTop(page, page.locator("#recent-heading"), 24);
  },
  // Shows › All shows.
  "phone-shows": async (page) => {
    await page.goto(`${BASE}#/shows`);
    await page.getByLabel("Browse shows").getByRole("button", { name: "All shows" }).click();
    await page.locator(".show-card img").first().waitFor();
    await settle(page);
  },
  // Shows, as it opens: today's schedule.
  "phone-schedule": async (page) => {
    await page.goto(`${BASE}#/shows`);
    await settle(page);
  },
  // Shows › Hosts: the station's hosts, from xpn.org.
  "phone-hosts": async (page) => {
    await page.goto(`${BASE}#/shows`);
    await page.getByLabel("Browse shows").getByRole("button", { name: "Hosts" }).click();
    await page.locator(".host-card img").first().waitFor();
    await settle(page);
  },
  // A host's sheet, opened from World Cafe's: Raina Douris.
  "phone-host": async (page) => {
    await page.goto(`${BASE}#/shows/show/worldcafe`);
    await page
      .getByRole("dialog", { name: "World Cafe" })
      .getByRole("button", { name: "Raina Douris" })
      .click();
    await page.getByRole("dialog", { name: "Raina Douris" }).locator("img").first().waitFor();
    await settle(page);
  },
  // A Sleepy Hollow broadcast playing, its page open from the mini player.
  "phone-episode": async (page) => {
    await openArchive(page);
    await page
      .getByRole("region", { name: "Sleepy Hollow" })
      .locator("button.archive-open")
      .first()
      .click();
    await page
      .locator('.player-bar[data-source="episode"][data-playing]')
      .waitFor({ timeout: 10000 });
    await openFullPlayer(page);
    await page.getByRole("button", { name: "About this episode" }).click();
    await page.locator(".episode-actions").waitFor();
    await page.waitForTimeout(900);
    await settle(page);
  },
  // The full player: the station's, and an episode's.
  "phone-player": async (page) => {
    await page.goto(`${BASE}#/shows`);
    await playStation(page);
    await settle(page);
    await openFullPlayer(page);
  },
  "phone-episode-player": async (page) => {
    await openArchive(page);
    await playEpisodeRow(page, 0);
    await settle(page);
    await openFullPlayer(page);
  },
  // Connect, where it plays, from the mini player.
  "phone-connect": async (page) => {
    await page.goto(`${BASE}#/shows`);
    await playStation(page);
    await settle(page);
    await page.locator(".player-now .player-cast").click();
    await page.locator(".output-sheet[open]").waitFor();
    await page.waitForTimeout(900);
  },
  // A video's watch page, and the same scrolled to its end.
  "phone-video-playing": async (page) => {
    await openWatch(page);
    await settle(page);
  },
  "phone-video-more": async (page) => {
    await openWatch(page);
    await settle(page);
    await page
      .locator("dialog.watch, .watch-page, dialog")
      .last()
      .evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await page.waitForTimeout(600);
  },
  // Favorites during the member drive, its banner up.
  "phone-drive": async (page) => {
    await stored(page, "xpn.updates.dismissed", []);
    await page.goto(`${BASE}#/favorites`);
    await page.locator(".station-banner").first().waitFor({ timeout: 10000 });
    await settle(page);
  },
  // Concerts, from the top.
  "phone-concerts": async (page) => {
    await openConcerts(page);
    await settle(page);
  },
  // A concert's sheet (saving one no longer brings a notice; the calendar
  // is here). The file keeps its name.
  "phone-toast-concert": async (page) => {
    await openConcerts(page);
    await settle(page);
    await page.locator(".concert-open").first().click();
    await page.locator(".concert-sheet").waitFor();
    await page.waitForTimeout(600);
  },
  // Favorites › Concerts, two saved.
  "phone-fav-concerts": async (page) => {
    await openConcerts(page);
    const hearts = page.locator(".concert-row > button[aria-pressed]");
    await hearts.nth(0).click();
    await hearts.nth(2).click();
    await favoritesTab(page, "Concerts");
    await page.locator(".concert-row:visible").first().waitFor();
    await settle(page);
    // Without the notice that they were saved.
    await page.locator(".toast").first().waitFor({ state: "hidden", timeout: 10000 });
  },
  // Concerts while Free at Noon is live: the Live band across the top.
  "phone-livebanner": async (page) => {
    await at(page, LIVE_NOW);
    await openConcerts(page);
    await settle(page);
  },
  // Settings: the radio alarm, set for weekdays at 7.
  "phone-settings": async (page) => {
    await stored(page, "xpn.alarm.v1", { ...ALARM_NOW, time: "07:00" });
    await page.goto(`${BASE}#/settings`);
    await page.getByRole("heading", { name: "Radio alarm" }).waitFor();
    await settle(page);
  },
  "phone-reminders": async (page) => {
    await stored(page, "xpn.reminders", { enabled: true, lead: 5 });
    await settingsAt(page, "Show reminders");
  },
  "phone-alerts": async (page) => {
    await stored(page, "xpn.alerts", { on: true });
    await settingsAt(page, "Notifications from WXPN");
  },
  "phone-newsletter": (page) => settingsAt(page, "Newsletter"),
  // The radio alarm ringing.
  "phone-alarm": async (page) => {
    await stored(page, "xpn.alarm.v1", ALARM_NOW);
    await page.goto(`${BASE}#/listen`);
    await page.locator(".alarm-banner").waitFor({ timeout: 25000 });
    await settle(page);
  },
  // Listen while the playlist is still loading.
  "phone-loading": async (page) => {
    await page.route(/\/json\/\d{4}-\d\d-\d\d\.json$/, () => {});
    await page.goto(`${BASE}#/listen`);
    await page.locator(".skeleton-row").first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(800);
  },
  // Tablet, portrait: Listen. Tablet, landscape: Concerts.
  "tablet-listen": async (page) => {
    await openListen(page);
    await settle(page);
  },
  "tabletwide-concerts": async (page) => {
    await openConcerts(page);
    await settle(page);
  },
  // Desktop: Listen, and a video's watch page.
  "desk-listen": async (page) => {
    await openListen(page);
    await settle(page);
  },
  "desk-video-playing": async (page) => {
    await openWatch(page);
    await settle(page);
  },
  // Desktop: the archive with the second broadcast playing.
  "desk-archive": async (page) => {
    await openArchive(page);
    await playEpisodeRow(page, 1);
    await settle(page);
  },
  // Desktop: Videos.
  "desk-videos": async (page) => {
    await openVideos(page);
    await settle(page);
  },
  // Desktop: World Cafe's sheet over the schedule.
  "desk-sheet": async (page) => {
    needVideos();
    await page.goto(`${BASE}#/shows/show/worldcafe`);
    await page
      .getByRole("dialog", { name: "World Cafe" })
      .locator(".video-card img")
      .first()
      .waitFor();
    await settle(page);
  },
};

// Google Play's shots are the App Store's screens, as an Android phone shows
// them (Cast where an iPhone has AirPlay, below). The iPad's is Listen alone.
for (const name of Object.keys(SHOTS).filter((name) => name.startsWith("store-"))) {
  SHOTS[name.replace("store-", "play-")] = SHOTS[name];
}
SHOTS["ipad-listen"] = SHOTS["store-listen"];

// The alarm at the shots' moment (a Tuesday, 3:02pm Eastern).
const ALARM_NOW = {
  enabled: true,
  time: "15:02",
  streamId: "xpn",
  repeatDays: [1, 2, 3, 4, 5],
  volume: 70,
  snoozeMinutes: 10,
};

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SHOTS);
const unknown = wanted.filter((name) => !SHOTS[name]);
if (unknown.length) throw new Error(`No such shot: ${unknown.join(", ")}`);

const [events, ...arts] = await Promise.all([concerts(), ...PLAYED.map(songArt)]);
const ART = new Map(PLAYED.map((song, i) => [artUrl(song), arts[i]]));
await mkdir(OUT, { recursive: true });
// What went into the shots, beside them (CI logs aren't always to hand).
const notes = [];
const note = (line) => {
  console.log(line);
  notes.push(line);
};
note(`Concerts that week: ${events.length}`);
PLAYED.forEach((song, i) => note(`Artwork for ${song.title}: ${arts[i]?.length || "none"}`));

// Chromium, or with SCREENS_BROWSER=webkit, WebKit (Safari's engine, to see
// how the iPhone app draws what Chromium might draw differently).
const browser =
  process.env.SCREENS_BROWSER === "webkit"
    ? await webkit.launch()
    : await chromium.launch({
        // No scrollbars, as on a Mac until the page scrolls. The scale is for
        // the glass (styles/glass.css): with only the devices' own, Chromium
        // leaves the lower half of a pane without its blur.
        args: [
          "--autoplay-policy=no-user-gesture-required",
          "--hide-scrollbars",
          "--force-device-scale-factor=2",
        ],
        // A browser already on the machine (PLAYWRIGHT_CHROMIUM), else Playwright's own.
        executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
      });
// Phone shots at an iPhone 18 Pro's size; "desk-" shots in a laptop's window;
// store shots at the store's iPhone (6.9") and iPad (13") sizes.
const STORE_PHONE = {
  viewport: { width: 440, height: 956 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
};
const DEVICES = {
  phone: {
    // Named as an iPhone, so the app says "This iPhone".
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    viewport: { width: 402, height: 874 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  desk: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.25 },
  store: STORE_PHONE,
  play: STORE_PHONE,
  tablet: {
    viewport: { width: 820, height: 1180 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  tabletwide: {
    viewport: { width: 1180, height: 820 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  ipad: {
    viewport: { width: 1032, height: 1376 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
};
const deviceOf = (name) => (name.split("-")[0] in DEVICES ? name.split("-")[0] : "phone");
// Store shots are light only, as the listings show them.
const LIGHT_ONLY = ["store", "play", "ipad"];
// The App Store's shots offer AirPlay, as an iPhone or iPad does; Chromium
// offers Cast.
const APPLE = ["phone", "store", "ipad"];

// The phones and the iPad are drawn as such, with the app as it runs there.
const DRAWN = {
  phone: HARDWARE.iphone,
  store: HARDWARE.iphone,
  play: HARDWARE.android,
  ipad: HARDWARE.ipad,
};
// A phone rings the alarm and reminds with its own notification; these show
// them in the app, as a browser does.
const IN_A_BROWSER = ["phone-alarm", "phone-reminder", "store-alarm", "play-alarm"];
for (const [theme, device] of ["light", "dark"].flatMap((t) =>
  Object.keys(DEVICES).map((d) => [t, d]),
)) {
  const shots = wanted.filter(
    (name) => deviceOf(name) === device && !(theme === "dark" && LIGHT_ONLY.includes(device)),
  );
  if (!shots.length) continue;
  const context = await browser.newContext({
    ...DEVICES[device],
    colorScheme: theme,
    locale: "en-US",
    timezoneId: "America/New_York",
  });
  await context.addInitScript(
    ({ appearance, saved, seen }) => {
      const store = globalThis.localStorage;
      store.setItem("xpn.onboarded", "true");
      store.setItem("xpn.appearance", JSON.stringify(appearance));
      store.setItem("xpn.favorites.v1", JSON.stringify(saved));
      // The member drive banner is a shot of its own (phone-drive).
      store.setItem("xpn.updates.dismissed", JSON.stringify(["sample-fall-drive"]));
      // Concerts by the saved artists, already announced: no notice over a shot.
      store.setItem("xpn.concertAlerts.v1", JSON.stringify({ enabled: true, seen }));
    },
    { appearance: theme, saved: favorites(), seen: events.map((e) => String(e.id)) },
  );
  if (APPLE.includes(device)) {
    await context.addInitScript(() => {
      globalThis.HTMLMediaElement.prototype.webkitShowPlaybackTargetPicker = () => {};
    });
  }
  // A Mac's scrollbars float over the page, so the gutter the app keeps for
  // them (styles/base.css) is empty there; here it would show as a strip.
  if (device === "desk") {
    await context.addInitScript(() => {
      const doc = globalThis.document;
      doc.addEventListener("DOMContentLoaded", () => {
        const style = doc.createElement("style");
        style.textContent = "html { scrollbar-gutter: auto; }";
        doc.head.append(style);
      });
    });
  }
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(BASE).origin) return route.continue();
    if (/\/json\/\d{4}-\d\d-\d\d\.json$/.test(url.pathname)) return json(route, playlist());
    if (/nowplaying/i.test(url.pathname)) {
      const { title, artist } = ON_AIR;
      return json(route, [{ song: title, artist, duration: "05:00", image: artUrl(ON_AIR) }]);
    }
    if (ART.get(url.href)) {
      return route.fulfill({
        status: 200,
        contentType: "image/jpeg",
        headers: CORS,
        body: ART.get(url.href),
      });
    }
    if (url.hostname === "xpn.org" && url.pathname.startsWith("/program/")) {
      const slug = url.pathname.split("/")[2];
      if (!ARCHIVE[slug]) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({
        status: 200,
        contentType: "text/html",
        headers: CORS,
        body: archivePage(slug),
      });
    }
    // Where a broadcast's audio is (archive.js, findAudio), and the audio.
    if (url.hostname === "tools.xpn.org") return json(route, { url: `${AUDIO}broadcast.mp3` });
    if (url.href.startsWith(AUDIO)) {
      return route.fulfill({ status: 200, contentType: "audio/mpeg", body: EPISODE_AUDIO });
    }
    if (url.hostname === "players.brightcove.net" && url.pathname.endsWith("/config.json")) {
      return json(route, { video_cloud: { policy_key: "screens" } });
    }
    // The player itself, in the watch page's frame: Brightcove's own, live.
    if (url.hostname === "players.brightcove.net") return route.continue();
    if (url.hostname === "edge.api.brightcove.com" && /\/videos\/\d+$/.test(url.pathname)) {
      return route.continue();
    }
    if (/(^|\.)(brightcove|boltdns|akamaihd|brightcovecdn)\.(com|net)$/.test(url.hostname)) {
      if (!url.href.startsWith(POSTERS) && url.hostname !== "edge.api.brightcove.com") {
        return route.continue();
      }
    }
    if (url.hostname === "edge.api.brightcove.com") {
      if (route.request().method() === "OPTIONS") {
        return route.fulfill({ status: 204, headers: CORS, body: "" });
      }
      const playlist = /\/playlists\/(\d+)/.exec(url.pathname)?.[1];
      const first = Number(url.searchParams.get("offset") || 0) === 0;
      const videos = first && VIDEOS?.[playlist] ? VIDEOS[playlist].map(withPoster) : [];
      return json(route, { videos });
    }
    if (url.href.startsWith(POSTERS)) {
      const poster = await readFile(`${FIXTURES}/${url.pathname.split("/").pop()}`).catch(
        () => null,
      );
      if (!poster) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ status: 200, contentType: "image/jpeg", headers: CORS, body: poster });
    }
    if (/\.xpn\.org$/.test(url.hostname) && /mp3|nopreroll/.test(url.pathname)) {
      return route.fulfill({ status: 200, contentType: "audio/mpeg", body: SILENCE });
    }
    if (url.hostname === "xpn.org" && url.pathname.includes("/tribe/events/")) {
      return json(route, { events, total: events.length, total_pages: 1 });
    }
    // Age limits, read live like the calendar.
    if (url.hostname === "xpn.org" && url.pathname.includes("/wp-json/acf/")) {
      return route.continue();
    }
    return route.fulfill({ status: 404, body: "" });
  });
  for (const name of shots) {
    const page = await context.newPage();
    await at(page, NOW);
    const drawn = DRAWN[device];
    if (drawn) await runAs(page, drawn, !IN_A_BROWSER.includes(name));
    try {
      await SHOTS[name](page);
      if (drawn) await drawBars(page, drawn);
      const file = `${OUT}/${name}-${theme}.png`;
      await writeFile(file, await page.screenshot({ animations: "disabled", caret: "hide" }));
      note(`Wrote ${file}`);
    } catch (error) {
      // One shot that can't be taken doesn't cost the rest; it's noted.
      note(`Couldn't take ${name} (${theme}): ${error.message.split("\n")[0]}`);
      await page.screenshot({ path: `${OUT}/failed-${name}-${theme}.png` }).catch(() => {});
    }
    await page.close();
  }
  await context.close();
}
await browser.close();
await writeFile(`${OUT}/notes.txt`, `${notes.join("\n")}\n`);
