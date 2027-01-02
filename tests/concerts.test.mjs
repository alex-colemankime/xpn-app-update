import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ageLabel,
  concertPlace,
  inShowOrder,
  splitBill,
  calendarPageUrl,
  easternToday,
  fetchConcertResult,
  filterConcerts,
  rangeLabel,
  isoDate,
  keptCalendar,
  normalizeEvent,
  upcomingConcerts,
  worseThanShown,
} from "../concerts.js";

test("concert dates keep the Eastern calendar day for evening events", () => {
  // The original bug: an 8pm ET show landed on the next day via toISOString.
  assert.equal(isoDate("2026-06-12 20:00:00"), "2026-06-12");
  assert.equal(isoDate("2026-06-12T20:00:00-04:00"), "2026-06-12");
  assert.equal(isoDate("2026-06-13T02:00:00Z"), "2026-06-12"); // 10pm ET
  assert.equal(isoDate("2026-06-12"), "2026-06-12");
  assert.equal(isoDate("not a date"), "");
  assert.equal(isoDate(undefined), "");
});

test("a feed becomes upcoming concerts, soonest first", () => {
  const events = [
    { id: 3, title: { rendered: "Later" }, start_date: "2026-10-20 20:00:00" },
    { id: 1, title: "Tonight", start_date: "2026-09-28 20:00:00", url: "javascript:x" },
    { id: 2, title: "Last week", start_date: "2026-09-20 20:00:00" },
    { id: 4, title: "", start_date: "2026-10-01" },
    { id: 5, title: "No date" },
  ];
  const list = upcomingConcerts(events, "2026-09-28");
  assert.deepEqual(
    list.map((c) => c.artist),
    ["Tonight", "Later"],
  );
  assert.equal(list[0].ticketUrl, "");
  assert.equal(easternToday(new Date("2026-09-29T02:00:00Z")), "2026-09-28", "10pm ET");
});

// The shape xpn.org's calendar (The Events Calendar) returns.
const tecEvent = (over = {}) => ({
  id: 510352,
  title: "Bright Eyes / Lullaby For The Working Class",
  start_date: "2026-10-07 00:00:00",
  start_date_details: { year: "2026", month: "10", day: "07", hour: "00", minutes: "00" },
  all_day: true,
  url: "https://xpn.org/event/bright-eyes-lullaby-for-the-working-class/",
  website: "https://utphilly.com/events/detail/?event_id=1484028",
  venue: { venue: "Union Transfer", city: "Philadelphia" },
  categories: [
    { id: 24, name: "Philadelphia Area" },
    { id: 21, name: "WXPN Welcomes" },
    { id: 25, name: "Events Regions" },
  ],
  hide_from_listings: false,
  ...over,
});

test("calendar events read as concerts: regions, WXPN Welcomes, Free at Noon, links", () => {
  const c = normalizeEvent(tecEvent());
  assert.equal(c.id, "510352");
  assert.equal(c.date, "2026-10-07");
  assert.equal(c.artist, "Bright Eyes / Lullaby For The Working Class");
  assert.equal(c.venue, "Union Transfer");
  assert.deepEqual(
    c.regions,
    ["Philadelphia Area"],
    "WXPN Welcomes and the internal parent are not regions",
  );
  assert.equal(c.xpnWelcomes, true);
  assert.equal(c.freeAtNoon, false);
  assert.match(c.ticketUrl, /^https:\/\/utphilly\.com/);
  assert.match(c.pageUrl, /^https:\/\/xpn\.org\/event\//);
  const fan = normalizeEvent(
    tecEvent({
      id: 511367,
      title: "WXPN Free At Noon: WESLEY STACE",
      venue: { venue: "The Music Hall at World Stage (formerly World Cafe Live)" },
      categories: [
        { id: 33960, name: "Free At Noon" },
        { id: 24, name: "Philadelphia Area" },
      ],
    }),
  );
  assert.equal(fan.freeAtNoon, true);
  assert.equal(fan.xpnWelcomes, false);
  assert.equal(
    normalizeEvent(tecEvent({ title: "Ortlieb&#8217;s Night &#038; Day" })).artist,
    "Ortlieb’s Night & Day",
  );
});

test("hidden and past calendar events are left out", () => {
  const list = upcomingConcerts(
    [
      tecEvent(),
      tecEvent({ id: 2, hide_from_listings: true }),
      tecEvent({ id: 3, start_date_details: { year: "2026", month: "9", day: "1" } }),
    ],
    "2026-10-05",
  );
  assert.deepEqual(
    list.map((c) => c.id),
    ["510352"],
  );
});

test("ages read the way the website writes them", () => {
  assert.equal(ageLabel("AA"), "All ages");
  assert.equal(ageLabel("21+"), "21+");
  assert.equal(ageLabel(""), "");
  assert.equal(ageLabel(undefined), "");
});

test("the calendar is asked for a year of events, page by page", () => {
  const url = new URL(
    calendarPageUrl("https://xpn.org/wp-json/tribe/events/v1/events", 2, "2026-10-05"),
  );
  assert.equal(url.searchParams.get("start_date"), "2026-10-05");
  assert.equal(url.searchParams.get("end_date"), "2027-10-05 23:59:59");
  assert.equal(url.searchParams.get("per_page"), "50");
  assert.equal(url.searchParams.get("page"), "2");
});

test("every page of the calendar is loaded; failures are errors or marked partial, never made-up events", async (t) => {
  t.mock.method(globalThis, "fetch");
  const pages = {
    1: [tecEvent({ id: 1, start_date_details: { year: "2099", month: "1", day: "2" } })],
    2: [tecEvent({ id: 2, start_date_details: { year: "2099", month: "1", day: "1" } })],
  };
  globalThis.fetch.mock.mockImplementation(async (url) => {
    const page = new URL(url).searchParams.get("page");
    return { ok: true, status: 200, json: async () => ({ events: pages[page], total_pages: 2 }) };
  });
  const result = await fetchConcertResult(
    undefined,
    "https://xpn.org/wp-json/tribe/events/v1/events",
  );
  assert.equal(result.source, "live");
  assert.equal(result.partial, false);
  assert.deepEqual(
    result.concerts.map((c) => c.id),
    ["2", "1"],
    "merged and sorted by date",
  );

  // A later page failing is reported, not passed off as the whole calendar.
  globalThis.fetch.mock.mockImplementation(async (url) => {
    const page = new URL(url).searchParams.get("page");
    if (page === "2") return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ events: pages[page], total_pages: 2 }) };
  });
  const partial = await fetchConcertResult(undefined, "https://x.test/events");
  assert.equal(partial.source, "live");
  assert.equal(partial.partial, true, "marked incomplete, so the screen offers to try again");
  assert.deepEqual(
    partial.concerts.map((c) => c.id),
    ["1"],
  );

  globalThis.fetch.mock.mockImplementation(async () => ({
    ok: true,
    status: 404,
    json: async () => ({}),
  }));
  assert.deepEqual(await fetchConcertResult(undefined, "https://x.test/events"), {
    concerts: [],
    source: "live",
    partial: false,
    through: "",
    notFound: true,
  });

  globalThis.fetch.mock.mockImplementation(async () => ({
    ok: false,
    status: 500,
    json: async () => ({}),
  }));
  assert.deepEqual(await fetchConcertResult(undefined, "https://x.test/events"), {
    concerts: [],
    source: "error",
    partial: false,
    through: "",
  });
  assert.deepEqual(await fetchConcertResult(undefined, ""), {
    concerts: [],
    source: "unconfigured",
    partial: false,
    through: "",
  });
});

test("filters combine: WXPN Welcomes in the Philadelphia Area, not one or the other", () => {
  const concert = (id, date, regions, extra = {}) => ({
    id,
    date,
    artist: `Artist ${id}`,
    venue: "Venue",
    city: "Philadelphia",
    regions,
    xpnWelcomes: false,
    freeAtNoon: false,
    ...extra,
  });
  const list = [
    concert("welcomes-philly", "2026-10-09", ["Philadelphia Area"], { xpnWelcomes: true }),
    concert("welcomes-delaware", "2026-10-10", ["Delaware"], { xpnWelcomes: true }),
    concert("philly", "2026-10-10", ["Philadelphia Area"]),
    concert("lehigh", "2026-10-20", ["Lehigh Valley"], { city: "Bethlehem" }),
  ];
  const ids = (options) =>
    filterConcerts(list, { today: "2026-10-06", ...options }).map((c) => c.id);
  assert.deepEqual(ids({ regions: ["Philadelphia Area"], tags: ["welcomes"] }), [
    "welcomes-philly",
  ]);
  assert.deepEqual(ids({ tags: ["welcomes"] }), ["welcomes-philly", "welcomes-delaware"]);
  assert.deepEqual(
    ids({ regions: ["Philadelphia Area", "Lehigh Valley"] }),
    ["welcomes-philly", "philly", "lehigh"],
    "regions chosen together mean any of them",
  );
  assert.deepEqual(ids({ when: "weekend" }), ["welcomes-philly", "welcomes-delaware", "philly"]);
  assert.deepEqual(
    ids({ when: "range", range: { from: "2026-10-10", to: "2026-10-20" } }),
    ["welcomes-delaware", "philly", "lehigh"],
    "a chosen range includes both ends",
  );
  assert.deepEqual(ids({ when: "range", range: { from: "2026-10-11", to: "" } }), ["lehigh"]);
  assert.deepEqual(
    ids({ words: ["bethlehem"] }),
    ["lehigh"],
    "search reads artist, venue and city",
  );
  assert.deepEqual(ids({}), ["welcomes-philly", "welcomes-delaware", "philly", "lehigh"]);
});

test("a long calendar is read to its last page; past the limit it says how far it reaches", async (t) => {
  const day = (n) => {
    const d = new Date(Date.UTC(2099, 0, 1 + n));
    return {
      year: String(d.getUTCFullYear()),
      month: String(d.getUTCMonth() + 1),
      day: String(d.getUTCDate()),
    };
  };
  const requested = [];
  let total = 9;
  t.mock.method(globalThis, "fetch");
  globalThis.fetch.mock.mockImplementation(async (url) => {
    const page = Number(new URL(url).searchParams.get("page"));
    requested.push(page);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        events: [tecEvent({ id: page, start_date_details: day(page) })],
        total_pages: total,
      }),
    };
  });
  const early = [];
  const nine = await fetchConcertResult(undefined, "https://x.test/events", (concerts) =>
    early.push({ ids: concerts.map((c) => c.id), pagesAsked: requested.length }),
  );
  assert.deepEqual(early, [{ ids: ["1"], pagesAsked: 1 }], "the soonest show before the rest");
  assert.deepEqual(
    [...new Set(requested)].sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
  );
  assert.equal(nine.concerts.length, 9, "the ninth page is not dropped");
  assert.equal(nine.partial, false);
  assert.equal(nine.through, "", "the whole calendar");

  total = 45;
  requested.length = 0;
  const capped = await fetchConcertResult(undefined, "https://x.test/events");
  assert.equal(capped.concerts.length, 30);
  assert.equal(capped.through, capped.concerts.at(-1).date, "says how far the list reaches");
});

test("a chosen range reads short", () => {
  assert.equal(rangeLabel({ from: "2026-10-14", to: "2026-10-20" }), "Oct. 14–20");
  assert.equal(rangeLabel({ from: "2026-10-30", to: "2026-11-02" }), "Oct. 30 – Nov. 2");
  assert.equal(rangeLabel({ from: "2026-10-14", to: "2026-10-14" }), "Oct. 14");
  assert.equal(rangeLabel({ from: "2026-10-14", to: "" }), "From Oct. 14");
  assert.equal(rangeLabel({ from: "", to: "2026-10-20" }), "Through Oct. 20");
});

test("a bill splits into its headliner and the acts supporting it", () => {
  assert.deepEqual(splitBill("Beck / Ioanna Gika / Wayne Faler"), {
    headliner: "Beck",
    support: ["Ioanna Gika", "Wayne Faler"],
  });
  assert.deepEqual(splitBill("Phantom Planet"), { headliner: "Phantom Planet", support: [] });
  // Empty parts, and doubled spaces, from the feed.
  assert.deepEqual(splitBill("Disaster Artist /  Nysa / "), {
    headliner: "Disaster Artist",
    support: ["Nysa"],
  });
  // A slash inside parentheses, or without spaces, is part of a name.
  assert.deepEqual(
    splitBill("John Scofield's Electrospective (feat. Adam Deitch / Oteil Burbridge)"),
    {
      headliner: "John Scofield's Electrospective (feat. Adam Deitch / Oteil Burbridge)",
      support: [],
    },
  );
  assert.deepEqual(splitBill("AC/DC Tribute / Back in Black"), {
    headliner: "AC/DC Tribute",
    support: ["Back in Black"],
  });
  assert.deepEqual(splitBill(""), { headliner: "", support: [] });
});

test("a row names the town, or a region other than the one nearly every concert is in", () => {
  assert.equal(concertPlace({ city: "Glenside", region: "Philadelphia Area" }), "Glenside");
  assert.equal(concertPlace({ city: "", region: "Philadelphia Area" }), "");
  assert.equal(concertPlace({ city: "", region: "Lehigh Valley" }), "Lehigh Valley");
  assert.equal(concertPlace({}), "");
});

test("a list is shown by day, the station's own shows first within a day, before it is paged", () => {
  const list = [
    { id: "a", date: "2026-10-07" },
    { id: "b", date: "2026-10-06" },
    { id: "c", date: "2026-10-07", xpnWelcomes: true },
    { id: "d", date: "2026-10-07", freeAtNoon: true, xpnWelcomes: true },
    { id: "e", date: "2026-10-07" },
  ];
  assert.deepEqual(
    inShowOrder(list).map((c) => c.id),
    ["b", "d", "c", "a", "e"],
  );
  assert.equal(list[0].id, "a", "the list itself is left as it was");
});

test("a concert keeps its time only when the calendar's is a real one", async () => {
  const { timesOf } = await import("../concerts.js");
  const at = (start_date, end_date, all_day = false) => timesOf({ start_date, end_date, all_day });
  assert.deepEqual(at("2026-10-23 12:00:00", "2026-10-23 13:00:00"), {
    time: "12:00",
    endTime: "13:00",
  });
  assert.deepEqual(at("2026-10-23 20:00:00", "2026-10-24 01:00:00"), {
    time: "20:00",
    endTime: null,
  });
  for (const placeholder of [
    at("2026-10-23 00:00:00", "2026-10-23 23:59:59"),
    at("2026-10-23 08:00:00", "2026-10-23 17:00:00"),
    at("2026-10-23 19:00:00", "2026-10-23 22:00:00", true),
  ]) {
    assert.deepEqual(placeholder, { time: null, endTime: null });
  }
});

test("a station show's title loses the show's name, and a name in capitals is set right", async () => {
  const { concertTitle } = await import("../concerts.js");
  assert.equal(
    concertTitle("WXPN Free At Noon: SAM AND LOUISE SULLIVAN"),
    "Sam and Louise Sullivan",
  );
  assert.equal(concertTitle("Free at Noon – Soccer Mommy"), "Soccer Mommy");
  assert.equal(concertTitle("WXPN Welcomes Steve Forbert"), "Steve Forbert");
  assert.equal(concertTitle("WXPN Welcomes: Boy Golden / Sam Sample"), "Boy Golden / Sam Sample");
  assert.equal(concertTitle("WXPN Welcomes"), "WXPN Welcomes");
  assert.equal(concertTitle("MGMT"), "MGMT");
  assert.equal(
    concertTitle("Bright Eyes / Lullaby For The Working Class"),
    "Bright Eyes / Lullaby For The Working Class",
  );
  assert.equal(concertTitle("THE O'JAYS"), "The O'Jays");
});

test("the calendar kept on the device reads back as it was read, minus what has passed", () => {
  const endpoint = "https://xpn.org/wp-json/tribe/events/v1/events";
  const at = Date.parse("2026-11-09T15:00:00-05:00");
  const concerts = upcomingConcerts(
    [
      tecEvent({ id: 1, start_date_details: { year: "2026", month: "11", day: "9" } }),
      tecEvent({ id: 2, start_date_details: { year: "2026", month: "11", day: "12" } }),
      tecEvent({ id: 3, start_date_details: { year: "2026", month: "12", day: "1" } }),
    ],
    "2026-11-09",
  );
  // As storage holds it: through JSON.
  const stored = JSON.parse(JSON.stringify({ at, endpoint, through: "2026-12-01", concerts }));

  // The same day: every concert, field for field as the calendar gave it.
  const sameDay = keptCalendar(stored, { now: at + 3600000, endpoint });
  assert.deepEqual(sameDay, { concerts, through: "2026-12-01", at });

  // Days later: the concerts since passed are gone.
  const later = keptCalendar(stored, { now: Date.parse("2026-11-12T09:00:00-05:00"), endpoint });
  assert.deepEqual(
    later.concerts.map((c) => c.id),
    ["2", "3"],
  );
});

test("a kept calendar that is damaged, too old or another calendar's is not used", () => {
  const endpoint = "https://xpn.org/wp-json/tribe/events/v1/events";
  const now = Date.parse("2026-11-09T15:00:00-05:00");
  const good = { id: "1", artist: "Hop Along", date: "2026-11-20" };
  const stored = (over) => ({ at: now - 60000, endpoint, concerts: [good], ...over });
  const read = (raw) => keptCalendar(raw, { now, endpoint });

  assert.equal(read(stored()).concerts.length, 1);
  assert.equal(read(null), null);
  assert.equal(read("[]"), null);
  assert.equal(read(stored({ concerts: "none" })), null);
  assert.equal(read(stored({ at: "yesterday" })), null);
  assert.equal(read(stored({ at: now + 86400000 })), null, "a time ahead of the clock");
  assert.equal(read(stored({ at: now - 15 * 86400000 })), null, "older than two weeks");
  assert.equal(read(stored({ endpoint: "https://elsewhere.test/events" })), null);

  // Damaged rows are dropped, and odd fields come back safe.
  const mixed = read(
    stored({
      through: 7,
      concerts: [
        null,
        "a concert",
        { id: 2, artist: "No text id", date: "2026-11-20" },
        { id: "3", artist: "Bad date", date: "tomorrow" },
        { ...good, regions: ["Philadelphia", 4], ticketUrl: "javascript:alert(1)", time: "8pm" },
      ],
    }),
  );
  assert.equal(mixed.through, "");
  assert.deepEqual(mixed.concerts, [
    {
      id: "1",
      date: "2026-11-20",
      artist: "Hop Along",
      venue: "",
      city: "",
      region: "",
      regions: ["Philadelphia"],
      age: "",
      xpnWelcomes: false,
      freeAtNoon: false,
      ticketUrl: "",
      pageUrl: "",
      image: "",
      hidden: false,
      time: null,
      endTime: null,
    },
  ]);
});

test("a malformed calendar page never looks like a complete empty calendar", async (t) => {
  const event = tecEvent({ id: 1, start_date_details: { year: "2099", month: "1", day: "2" } });
  const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
  const get = t.mock.method(globalThis, "fetch", async () => response({ error: "try later" }));
  assert.equal((await fetchConcertResult(undefined, "https://x.test/events")).source, "error");
  get.mock.mockImplementation(async (url) =>
    new URL(url).searchParams.get("page") === "1"
      ? response({ events: [event, event], total_pages: 2 })
      : response({ error: "try later" }),
  );
  const partial = await fetchConcertResult(undefined, "https://x.test/events");
  assert.equal(partial.source, "live");
  assert.equal(partial.partial, true);
  assert.deepEqual(
    partial.concerts.map((c) => c.id),
    ["1"],
  );
});

test("a read that fails, or a not-found that would empty the list, doesn't replace the list shown", () => {
  const listed = { source: "live", concerts: [{ id: "1" }], partial: true };
  assert.equal(worseThanShown({ source: "error", concerts: [] }, listed), true);
  assert.equal(worseThanShown({ source: "live", concerts: [], notFound: true }, listed), true);
  assert.equal(
    worseThanShown({ source: "live", concerts: [{ id: "2" }], partial: true }, listed),
    false,
  );
  assert.equal(worseThanShown({ source: "live", concerts: [], notFound: true }, null), false);
  assert.equal(
    worseThanShown(
      { source: "live", concerts: [{ id: "1" }], partial: true },
      { ...listed, partial: false },
    ),
    true,
  );
});

test("concert search finds names typed without accents or with either apostrophe", () => {
  const list = [
    { id: "1", artist: "Sinéad O’Connor", venue: "The Met", city: "Philadelphia", regions: [] },
  ];
  const find = (q) =>
    filterConcerts(list, { words: q.split(" "), today: "2000-01-01" }).map((c) => c.id);
  assert.deepEqual(find("sinead"), ["1"]);
  assert.deepEqual(find("o'connor"), ["1"]);
  assert.deepEqual(find("o’connor"), ["1"]);
});
