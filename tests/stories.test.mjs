// Stories from xpn.org (stories.js): a post becomes a story, whichever way
// the site built it; what is said about one; and the list as it loads, grows
// and is refreshed. The stories here are made up.
import { test } from "node:test";
import assert from "node:assert/strict";

const post = (id, more = {}) => ({
  id,
  date_gmt: `2026-12-${String(28 - id).padStart(2, "0")}T15:00:00`,
  link: `https://xpn.org/story-${id}/`,
  title: { rendered: `Story ${id}` },
  content: { rendered: `<p>Words of ${id}.</p>` },
  categories: [87],
  ...more,
});
// Every request made, and the answers waiting for them.
const asked = [];
const answers = [];
globalThis.fetch = async (url) => {
  asked.push(new URL(String(url)));
  const answer = answers.shift();
  if (!answer) return new Response("", { status: 500 });
  return new Response(JSON.stringify(await answer), { status: 200 });
};

const { episodeFor, getStories, hostNamed, joined, loadStories } = await import("../stories.js");
const { loadStoryRows, nprPlayer, opening, parseStory, storyDay, storyList, STORY_ROWS } =
  await import("../stories.js");
const { applySwitches } = await import("../features.js");
const [{ list: newest }] = STORY_ROWS;
const ids = (list) => list.map((s) => s.id).join(" ");

test("a post becomes a story, its text readable and its links checked", () => {
  const story = parseStory(
    post(1, {
      title: { rendered: "Ada &#038; the Tides on <em>Low Water</em>" },
      excerpt: { rendered: "<p>How a porch became a <em>record</em>.</p>\n" },
      content: { rendered: "<style>.a{color:red}</style><p>One.</p><script>x()</script>" },
      categories: [87, 67],
      reader_revenue_schema: { author: [{ name: "Raina Douris" }] },
      _embedded: {
        "wp:featuredmedia": [
          {
            source_url: "https://xpn.org/full.jpg",
            alt_text: "Ada at the piano",
            caption: { rendered: "<p>@ | photo by Lee Ray</p>\n" },
            media_details: { sizes: { medium_large: { source_url: "https://xpn.org/768.jpg" } } },
          },
        ],
      },
    }),
  );
  assert.deepEqual(story, {
    id: "1",
    title: "Ada & the Tides on Low Water",
    summary: "How a porch became a record.",
    topic: "World Cafe",
    author: "Raina Douris",
    published: "2026-12-27T15:00:00.000Z",
    url: "https://xpn.org/story-1/",
    photo: "https://xpn.org/768.jpg",
    thumb: "https://xpn.org/768.jpg",
    alt: "Ada at the piano",
    credit: "photo by Lee Ray",
    words: "<p>One.</p>",
  });
});

test("a story with no photo has none, and one without words is left out", () => {
  const story = parseStory(post(2, { link: "javascript:alert(1)" }));
  assert.equal(story.photo, "");
  assert.equal(story.url, "");
  assert.equal(story.topic, "", "“Music” says nothing");
  assert.equal(parseStory(post(3, { content: { rendered: " " } })), null);
  assert.equal(parseStory(post(3, { title: { rendered: "" } })), null);
  assert.equal(parseStory(null), null);
});

test("a story built from pieces (2022 to 2025) reads the same", () => {
  const { words } = parseStory(
    post(4, {
      content: { rendered: "" },
      acf: {
        components: [
          { acf_fc_layout: "bodytext", body: "<p>First.</p>" },
          { acf_fc_layout: "video", videourl: "https://youtu.be/abcdefghijk", title: 'A "B"' },
          { acf_fc_layout: "video", videourl: "" },
          {
            acf_fc_layout: "carousel",
            images: [
              { url: "https://xpn.org/a.jpg", width: 3, height: 2, alt: "", caption: "Ray <3" },
            ],
          },
          { acf_fc_layout: "carousel", images: false },
          { acf_fc_layout: "setlist", song_list: [{ song_title: "Coast" }] },
          { acf_fc_layout: "something_new", body: "?" },
        ],
      },
    }),
  );
  assert.equal(
    words,
    '<p>First.</p><iframe src="https://youtu.be/abcdefghijk" title="A &#34;B&#34;"></iframe>' +
      '<figure><img src="https://xpn.org/a.jpg" width="3" height="2" alt="">' +
      "<figcaption>Ray &#60;3</figcaption></figure><h3>Set list</h3><ol><li>Coast</li></ol>",
  );
});

test("its day is the station's: late on the 27th in Philadelphia is the 28th in London", () => {
  const now = Date.parse("2026-12-28T18:00:00Z");
  assert.equal(storyDay("2026-12-28T14:00:00.000Z", now), "Today");
  assert.equal(storyDay("2026-12-28T03:00:00.000Z", now), "Yesterday");
  assert.equal(storyDay("2026-12-25T14:00:00.000Z", now), "Dec. 25");
  assert.equal(storyDay("2025-06-03T14:00:00.000Z", now), "June 3, 2025");
});

test("a summary the site made of the story's own start is no summary", () => {
  const summary = (excerpt, words = "<h3>Listen</h3><p>Words of one.</p>") =>
    parseStory(post(1, { excerpt: { rendered: excerpt }, content: { rendered: words } })).summary;
  assert.equal(summary("<p>Words of one.</p>"), "");
  assert.equal(summary("<p>ListenWords of [&hellip;]</p>"), "", "cut off");
  assert.equal(summary("<p>Why one matters.</p>"), "Why one matters.");
  assert.equal(
    opening("<p> </p><pre>x</pre><p class='a'>The <b>first</b> words.</p><p>More</p>"),
    "The first words.",
  );
  assert.equal(opening("<h3>No paragraph</h3>"), "");
});

test("a host who wrote it is found by name, however the apostrophe is typed", () => {
  assert.equal(hostNamed("Debra D'Alessandro").slug, "debra-dalessandro");
  assert.equal(hostNamed("Lee Ray"), null);
  assert.equal(hostNamed(""), null);
});

test("NPR's player is found in the words", () => {
  const src = "https://www.npr.org/player/embed/nx-s1-1/nx-s1-mx-1-1";
  assert.equal(nprPlayer(`<p><iframe src="${src}" width="100%"></iframe></p>`), src);
  assert.equal(nprPlayer('<a href="https://www.npr.org/">NPR</a>'), "");
});

test("a World Cafe story finds its episode by the artist in its headline", () => {
  const episodes = [
    { title: "Low", date: "2026-12-15T19:00:00Z" },
    { title: "The Harbor Lights", date: "2026-12-15T19:00:00Z" },
    { title: "Old Friends", date: "2026-10-01T19:00:00Z" },
  ];
  const found = (title, topic = "World Cafe") =>
    episodeFor({ title, topic, published: "2026-12-24T15:00:00.000Z" }, episodes)?.title;
  assert.equal(found("Harbor Lights’ new album"), "The Harbor Lights");
  assert.equal(found("The Harbor Lights go home"), "The Harbor Lights");
  assert.equal(found("How Low’s last record came to be"), "Low");
  assert.equal(found("A slow, lowdown tune"), undefined, "whole words only");
  assert.equal(found("Old Friends return"), undefined, "months apart");
  assert.equal(found("This week on ‘World Cafe:’ Low, more"), undefined, "a roundup");
  assert.equal(found("Low play the Met", "Concert review"), undefined);
});

test("a refreshed list keeps what was read further down, unless there is a gap", () => {
  const s = (id) => ({ id: String(id), published: `2026-12-${28 - id}` });
  const before = { stories: [s(3), s(4), s(5), s(6)], next: "far" };
  assert.deepEqual(joined({ stories: [s(1), s(2), s(3), s(4)], next: "near" }, before), {
    stories: [s(1), s(2), s(3), s(4), s(5), s(6)],
    next: "far",
  });
  const page = { stories: [s(1), s(2)], next: "near" };
  assert.equal(joined(page, before), page, "nothing between 2 and 3 is known");
  assert.equal(joined(page, { stories: [], next: "" }), page);
});

test("the newest stories load, then the page after the last one", async () => {
  const first = Array.from({ length: 20 }, (_, i) => post(i + 1));
  answers.push(first);
  await loadStories();
  const { searchParams } = asked.at(-1);
  assert.equal(searchParams.get("categories_exclude"), "16622,16617,1");
  assert.equal(searchParams.has("before"), false);
  assert.equal(getStories().status, "live");
  assert.equal(getStories().stories.length, 20);
  await loadStories();
  assert.equal(asked.length, 1, "not asked again while fresh");

  // A failed page says so and can be tried again.
  await newest.more();
  assert.equal(getStories().moreFailed, true);
  assert.equal(getStories().stories.length, 20);
  answers.push([first[19], post(21)]);
  await newest.more();
  assert.equal(asked.at(-1).searchParams.get("before"), "2026-12-08T15:00:01.000Z");
  assert.equal(getStories().stories.length, 21, "the last one, read again, isn't shown twice");
  assert.equal(getStories().next, "", "a short page is the last");
  assert.equal(getStories().moreFailed, false);
});

test("a refresh that fails keeps the list; one that works keeps its later pages", async () => {
  await loadStories({ force: true });
  assert.equal(getStories().status, "error");
  assert.equal(getStories().stories.length, 21);
  answers.push([post(0), ...Array.from({ length: 19 }, (_, i) => post(i + 1))]);
  await loadStories({ force: true });
  assert.equal(getStories().status, "live");
  assert.equal(getStories().stories.length, 22);
  assert.equal(getStories().stories[0].id, "0");
});

test("a search is a list of its own", async () => {
  const list = storyList({ search: "harbor lights" });
  answers.push([post(7)]);
  await list.load();
  assert.equal(asked.at(-1).searchParams.get("search"), "harbor lights");
  assert.equal(ids(list.getSnapshot().stories), "7");
  const failing = storyList({ search: "nothing" });
  await failing.load();
  assert.equal(failing.getSnapshot().status, "error");
});

test("Discover's rows are the filters of xpn.org/read, and only what is old is read", async () => {
  // All stories are the newest, read above. Of the others, the last one fails.
  const before = asked.length;
  answers.push([post(8)], [post(9)]);
  await loadStoryRows();
  const read = () => asked.slice(before).map((url) => url.searchParams.get("categories"));
  assert.deepEqual(read(), ["89", "16534", "16862"]);
  await loadStoryRows();
  assert.equal(read().length, 3, "not again so soon, even the one that failed");
});

test("switched off by the station, nothing is asked for", async () => {
  applySwitches(["stories"]);
  const before = asked.length;
  await loadStories({ force: true });
  assert.equal(asked.length, before);
  applySwitches([]);
});

test("broken old-format content and unfamiliar block types do not break valid posts", () => {
  const story = parseStory(
    post(8, {
      content: { rendered: false },
      categories: 67,
      acf: {
        components: [
          null,
          { acf_fc_layout: "constructor" },
          { acf_fc_layout: "carousel", images: {} },
          { acf_fc_layout: "carousel", images: [null] },
          { acf_fc_layout: "setlist", song_list: "not a list" },
          { acf_fc_layout: "bodytext", body: "<p>Still readable.</p>" },
        ],
      },
    }),
  );
  assert.equal(story.words, "<p>Still readable.</p>");
  assert.equal(story.topic, "");
});

test("duplicate posts have one ID and a failed refresh preserves the last list", async () => {
  const list = storyList({ search: "test" });
  answers.push([post(1), post(1), null, post(2)]);
  await list.load();
  assert.equal(ids(list.getSnapshot().stories), "1 2");
  answers.push({ error: "temporarily unavailable" });
  await list.load();
  assert.equal(list.getSnapshot().status, "error");
  assert.equal(ids(list.getSnapshot().stories), "1 2");
});

test("a repeated full page signals a pagination problem rather than growing forever", async () => {
  const list = storyList({ search: "test" });
  const first = Array.from({ length: 20 }, (_, i) => post(i + 1));
  answers.push(first, first);
  await list.load();
  await list.more();
  assert.equal(list.getSnapshot().moreFailed, true);
  assert.equal(list.getSnapshot().stories.length, 20);
});

test("a full page with an invalid last timestamp still uses the last valid cursor", async () => {
  const list = storyList({ search: "test" });
  answers.push([
    ...Array.from({ length: 19 }, (_, i) => post(i + 1)),
    post(20, { date_gmt: null }),
  ]);
  await list.load();
  assert.equal(list.getSnapshot().status, "live");
  assert.equal(list.getSnapshot().next, "2026-12-09T15:00:01.000Z");
});

test("disabled stories cannot fetch additional pages or direct list loads", async () => {
  const list = storyList({ search: "test" });
  answers.push(Array.from({ length: 20 }, (_, i) => post(i + 1)));
  await list.load();
  const before = asked.length;
  applySwitches(["stories"]);
  try {
    await list.load();
    await list.more();
    assert.equal(asked.length, before);
  } finally {
    applySwitches([]);
  }
});
