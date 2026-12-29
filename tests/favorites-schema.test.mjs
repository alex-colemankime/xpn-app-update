// Saved items are rebuilt from explicit rules when read back (favorites.js),
// so a damaged record can't break a screen: a concert with an impossible
// date, or optional fields of the wrong type.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeWindow } from "./fake-window.mjs";

fakeWindow({
  storage: [
    [
      "xpn.favorites.v1",
      JSON.stringify({
        concerts: {
          bad: { id: "bad", artist: "Wilco", date: "zzzz" },
          feb30: { id: "feb30", artist: "Wilco", date: "2026-02-30" },
          good: {
            id: "good",
            artist: "Wilco",
            date: "2026-11-02",
            venue: { name: "not text" },
            ticketUrl: "javascript:alert(1)",
            pageUrl: "https://xpn.org/event/1/",
            regions: "Philadelphia",
            savedAt: 5,
          },
        },
        stories: {
          wordless: { id: "7", title: "No words" },
          odd: { id: "../7", title: "Not an id", words: "<p>Words</p>" },
          5: {
            id: "5",
            title: "A story",
            words: "<p>Words</p>",
            url: "javascript:alert(1)",
            photo: "https://xpn.org/a.jpg",
            author: { name: "not text" },
            published: "yesterday",
            savedAt: 5,
          },
        },
        episodes: {
          e1: {
            id: "e1",
            title: "Sunday, October 4",
            show: "sleepyhollow",
            audio: "https://podcast.example/a.mp3",
            duration: "long",
            page: "not a url",
          },
        },
        videos: {
          v1: { id: "not-digits", name: "x" },
          123: { id: "123", name: "Session", tags: [1, "worldcafe"] },
        },
        songs: {
          s: { title: "Coast", artist: "Kim Deal", img: { src: 1 }, time: "noon" },
          hour: { title: "Hour 2, Part 7", artist: "World Cafe", show: "worldcafe" },
          other: { title: "Hour 1", artist: "World Cafe", show: "nosuchshow" },
        },
      }),
    ],
  ],
});
const { getFavorite, toggleFavorite } = await import("../favorites.js");
const { calendarDay } = await import("../time.js");

test("a concert with an impossible date is dropped; the rest are repaired", () => {
  assert.equal(getFavorite("concerts", { id: "bad" }), null);
  assert.equal(getFavorite("concerts", { id: "feb30" }), null);
  const good = getFavorite("concerts", { id: "good" });
  assert.equal(good.venue, "", "a venue that isn't text is emptied");
  assert.equal(good.ticketUrl, "", "only web links survive");
  assert.equal(good.pageUrl, "https://xpn.org/event/1/");
  assert.deepEqual(good.regions, []);
  assert.equal(good.savedAt, 5);
  // What the row does with it now works.
  assert.doesNotThrow(() =>
    new Intl.DateTimeFormat("en-US").format(new Date(`${good.date}T12:00:00`)),
  );
});

test("a saved episode keeps a podcast's audio, and its damaged fields are emptied", () => {
  const episode = getFavorite("episodes", { id: "e1" });
  assert.equal(episode.audio, "https://podcast.example/a.mp3");
  assert.equal(episode.duration, null);
  assert.equal(episode.page, "");
  assert.equal(episode.show, "sleepyhollow");
});

test("a saved story keeps its words; one without words or a real id is dropped", () => {
  const story = getFavorite("stories", { id: "5" });
  assert.equal(story.words, "<p>Words</p>");
  assert.equal(story.url, "", "only web links survive");
  assert.equal(story.photo, "https://xpn.org/a.jpg");
  assert.equal(story.author, "");
  assert.equal(story.published, "");
  assert.equal(getFavorite("stories", { id: "7" }), null);
  assert.equal(getFavorite("stories", { id: "../7" }), null);
});

test("other types are checked the same way", () => {
  assert.equal(getFavorite("videos", { id: "not-digits" }), null);
  assert.deepEqual(getFavorite("videos", { id: "123" }).tags, ["worldcafe"]);
  const song = getFavorite("songs", { title: "Coast", artist: "Kim Deal" });
  assert.equal(song.img, "");
  assert.equal(song.time, "");
  assert.equal(calendarDay("2028-02-29"), "2028-02-29");
  assert.equal(calendarDay("2027-02-29"), "");
});

test("new saves pass through the same rules", () => {
  toggleFavorite("concerts", { id: "new", artist: "Waxahatchee", date: "nope" });
  assert.equal(getFavorite("concerts", { id: "new" }), null);
});

test("a show's segment keeps its show, when the app knows it", () => {
  const segment = (title) => getFavorite("songs", { title, artist: "World Cafe" });
  assert.equal(segment("Hour 2, Part 7").show, "worldcafe", "so its heart takes the show's color");
  assert.equal(segment("Hour 1").show, undefined);
});
