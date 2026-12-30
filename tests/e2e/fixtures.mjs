// The outside world for end-to-end tests: the station's song feed, its
// streams (a few seconds of silence), and every other service answered as
// empty or unavailable, so tests are fast, repeatable and offline.
import { readFileSync } from "node:fs";
import { test as base, expect } from "@playwright/test";

const SILENCE = readFileSync(new URL("./fixtures/silence.mp3", import.meta.url));

export const SONGS = [
  ["Right Back to It", "Waxahatchee"],
  ["Billy Came Back", "This is Lorelei"],
  ["Cut Your Hair", "Pavement"],
];

// Eastern date and time, as the station's playlist files write them.
export function eastern(ms) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export const json = (route, body) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify(body),
  });

// Listings to show, not just empty states: concerts (one a WXPN Welcomes
// show), videos, and an archived show's broadcasts.
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
export const EVENTS = ["Waxahatchee", "Friko / Hand Habits", "Big Thief"].map((title, i) => {
  const [year, month, d] = day(i).split("-");
  return {
    id: 100 + i,
    title,
    start_date_details: { year, month, day: d },
    venue: { venue: "Union Transfer", city: "Philadelphia" },
    categories: [
      { id: 5, name: "Philadelphia Area" },
      ...(i === 1 ? [{ id: 21, name: "WXPN Welcomes" }] : []),
    ],
    website: "https://example.com/tickets",
    url: `https://xpn.org/event/${i}`,
  };
});
export const VIDEOS = Array.from({ length: 6 }, (_, i) => ({
  id: String(6400000000000 + i),
  name: `Artist ${i} - World Cafe | Studio Session`,
  duration: 600000,
  published_at: new Date(Date.now() - i * 86400000).toISOString(),
  tags: ["worldcafe"],
}));

// Made-up stories, as xpn.org's feed gives them (stories.js). The newest holds
// the parts a story is made of, and what must never reach the page.
const WORDS = `
<!-- a note --><style>.story-words { display: none }</style><script>alert(1)</script>
<iframe src="https://www.npr.org/player/embed/ada-1/ada-2"></iframe>
<p style="position: fixed" onclick="alert(1)">The Tides wrote <em>Low Water</em> on a porch.
<a href="https://example.com/ada">Their page</a> <a href="javascript:alert(1)">Not a link</a></p>
<img src="https://xpn.org/gone.jpg" onerror="alert(1)">
<p>&#8202;&#8221;We sat down,&#8221; Ada said&#8212;&#8221;and played.&#8221;</p>
<h2>What comes next</h2><ul><li>First <strong>song</strong></li><li>Second song</li></ul>
<figure class="wp-block-gallery"><figure><img src="https://xpn.org/photo-a-300x200.jpg" alt="Ada">
</figure><figure><img src="https://xpn.org/photo-b-300x200.jpg" alt="The Tides"></figure></figure>
<iframe src="https://www.youtube.com/embed/abcdefghijk?start=9" title="Ada on the porch"></iframe>
<iframe src="https://open.spotify.com/embed/album/x1" title="Spotify Embed: Low Water"></iframe>
<div class="track-element" data-guid="set-1">Their whole set</div>
<section class="wxpn-sg-audio-block"><h3>A talk</h3><button data-sg-item-id="talk-2"
data-audio-url="https://example.com/refused.mp3" data-title="A talk with Ada">Play</button></section>
<details><summary><h2><span>1. Ada</span><em>Low Water</em></h2></summary><p>Why it won.</p></details>
<form action="https://example.com"><input name="email"><button>Send</button></form>
<p><a href="#top">Back to top</a></p>`;
export const STORIES = Array.from({ length: 23 }, (_, i) => ({
  id: 900 - i,
  date_gmt: new Date(Date.now() - 60000 - i * 26 * 3600000).toISOString().slice(0, 19),
  link: `https://xpn.org/story-${i}/`,
  title: {
    rendered: i ? `A song from the porch, part ${i}` : "Ada &#038; the Tides find low water",
  },
  excerpt: { rendered: i ? "<p>Words from the porch.</p>" : "<p>How a porch became a record.</p>" },
  content: { rendered: i ? "<p>Words from the porch.</p>" : WORDS },
  // World Cafe's, then one for each filter of xpn.org/read.
  categories: [[67, 89, 16534, 16862][i] || 87],
  reader_revenue_schema: { author: [{ name: i ? "Lee Ray" : "Raina Douris" }] },
  _embedded: {
    "wp:featuredmedia": [{ source_url: `https://xpn.org/photo-${i}.jpg`, alt_text: "A porch" }],
  },
}));
async function routeStories(page) {
  await page.route(/xpn\.org\/photo-/, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><path fill="#578" d="M0 0h300v200H0z"/></svg>',
    }),
  );
  await page.route(/wp-json\/wp\/v2\/posts/, (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    const id = Number(/posts\/(\d+)/.exec(pathname)?.[1]);
    const one = STORIES.find((s) => s.id === id);
    if (id && !one)
      return route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" } });
    const before = searchParams.get("before") || "9";
    const search = searchParams.get("search") || "";
    const category = Number(searchParams.get("categories"));
    const found = STORIES.filter(
      (s) =>
        `${s.date_gmt}Z` < before &&
        s.title.rendered.includes(search) &&
        (!category || s.categories.includes(category)),
    );
    return json(route, one || found.slice(0, 20));
  });
}

// Answers the concert calendar, videos, stories and Sleepy Hollow's archive
// with the listings above (in place of the empty answers every test gets).
export async function routeListings(page) {
  await routeStories(page);
  await page.route(/wp-json\/tribe\/events/, (route) =>
    json(route, { events: EVENTS, total: EVENTS.length, total_pages: 1 }),
  );
  await page.route(/wp-json\/acf\//, (route) => json(route, { _xpn_age_restriction: "21+" }));
  await page.route(/players\.brightcove\.net\/.*config\.json/, (route) =>
    json(route, { video_cloud: { policy_key: "k" } }),
  );
  await page.route(/edge\.api\.brightcove\.com/, (route) =>
    json(route, {
      videos: Number(new URL(route.request().url()).searchParams.get("offset")) ? [] : VIDEOS,
    }),
  );
  await page.route(/xpn\.org\/program\/sleepy-hollow\//, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      headers: { "access-control-allow-origin": "*" },
      body: [4, 3]
        .map(
          (d) =>
            `<div data-track-url="https://media.xpn.org/archive/2026100${d}060000_sh.mp3" data-track-title="Sleepy Hollow - 10.0${d}.2026" data-track-guid="sh-${d}"></div>`,
        )
        .join(""),
    }),
  );
}

// Lets the page render what it has been given (two animation frames, so
// React's effects have run), then waits until nothing in `locator` (by
// default the whole page) is mid-animation or mid-transition. Endless
// animations, such as a loading spinner, and finished ones held at their end
// don't count.
export async function settle(page, locator = page.locator("html")) {
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  await expect
    .poll(() =>
      locator.evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .filter(
            (a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity,
          )
          .map((a) => `${a.transitionProperty || a.animationName}: ${a.effect.target.className}`),
      ),
    )
    .toEqual([]);
}

export const test = base.extend({
  page: async ({ page, context }, use) => {
    // First launch is over: no welcome.
    await context.addInitScript(() => {
      try {
        localStorage.setItem("xpn.onboarded", "true");
      } catch {
        /* storage off: the welcome would show */
      }
    });
    // One time for the whole test: a song at a new time is a new song, and
    // fades in again.
    const now = Date.now();
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
      const url = route.request().url();
      if (/playlist\/json\/\d{4}-\d\d-\d\d\.json|xpn2\/json\/\d{4}-\d\d-\d\d\.json/.test(url)) {
        return json(
          route,
          SONGS.map(([song, artist], i) => ({
            song,
            artist,
            album: "",
            image: "",
            timeslice: eastern(now - (i + 1) * 4 * 60000),
          })),
        );
      }
      if (/nowplaying\/.*\.json/.test(url)) {
        const [song, artist] = SONGS[0];
        return json(route, [{ song, artist, duration: "03:30", image: "" }]);
      }
      if (/xpnRecast/.test(url)) {
        return json(route, { url: "https://media.xpn.org/archive/episode.mp3", duration: 14400 });
      }
      if (/\.xpn\.org\/.*(mp3|nopreroll)/.test(url)) {
        return route.fulfill({ status: 200, contentType: "audio/mpeg", body: SILENCE });
      }
      if (/wp-json\/tribe\/events/.test(url)) return json(route, { events: [], total: 0 });
      if (/wp-json\/wp\/v2\/posts/.test(url)) return json(route, []);
      return route.fulfill({ status: 404, body: "" });
    });
    await use(page);
  },
});
export { expect };
