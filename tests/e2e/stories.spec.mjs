// Stories from xpn.org: on Listen, in their own tab, and open over the app
// with the player at the foot. The stories are made up (fixtures.mjs).
import { test, expect, json, routeListings, STORIES, VIDEOS } from "./fixtures.mjs";

const TITLE = "Ada & the Tides find low water";
const NEWEST = `/#/stories/story/${STORIES[0].id}`;
const listenLive = (page) =>
  page.locator(".now-controls").getByRole("button", { name: /^Listen live/ });

test.beforeEach(({ page }) => routeListings(page));

test("a story opens over Listen while the radio plays on, and closes to where it was", async ({
  page,
}) => {
  await page.goto("/#/listen");
  await listenLive(page).click();
  const card = page.getByRole("region", { name: "Read" }).getByRole("button", { name: TITLE });
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const place = () => page.evaluate(() => window.scrollY);
  const before = await place();
  // Tapped where it stands: card.click() can scroll the page first.
  const { x, y } = await card.boundingBox();
  await page.mouse.click(x + 40, y + 40);
  const story = page.getByRole("dialog", { name: TITLE });
  await expect(story.getByRole("heading", { level: 2, name: TITLE })).toBeFocused();
  await expect(story.getByText("How a porch became a record.")).toBeVisible();
  await expect(story.getByText(/^World Cafe (Today|Yesterday)$/)).toBeVisible();
  await expect(story.locator(".player-play")).toHaveAccessibleName(/^Pause/);
  // The player, which on phones is over the story, leaves its end clear.
  const last = story.locator(".story-more .story-card").last();
  const gapAtTheEnd = async () => {
    await story.locator(".story-scroll").evaluate((el) => el.scrollTo(0, el.scrollHeight));
    const { y, height } = await last.boundingBox();
    return (await story.locator(".player-bar").boundingBox()).y - y - height;
  };
  await expect.poll(gapAtTheEnd).toBeGreaterThan(0);

  // Its writer's page, a host's, opens over it, and Back closes that alone.
  const host = page.getByRole("dialog", { name: "Raina Douris" });
  await story.getByRole("button", { name: /^By Raina Douris/ }).click();
  await expect(host).toBeVisible();
  await page.goBack();
  await expect(host).toHaveCount(0);
  await expect(story).toBeVisible();

  // Another story takes its place, so Back closes the one that is open.
  await story.getByRole("button", { name: /part 1\b/ }).click();
  await expect(page.getByRole("dialog", { name: /part 1$/ })).toBeVisible();
  await page.goBack();
  await expect(page.locator(".story-page")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/listen$/);
  expect(await place()).toBe(before);
  await expect(card).toBeFocused();
});

test("a story is drawn from the parts the app knows, and nothing else reaches the page", async ({
  page,
}) => {
  await page.goto(NEWEST);
  const story = page.getByRole("dialog", { name: TITLE });
  const words = story.locator(".story-words");
  await expect(words.getByText("The Tides wrote Low Water on a porch.")).toBeVisible();
  await expect(
    words.locator("script, style, form, input, iframe, [style], [onclick], [onerror]"),
  ).toHaveCount(0);
  await expect(words.getByText("Back to top")).toHaveCount(0);
  await expect(words.locator("p", { hasNotText: /\S/ })).toHaveCount(0);
  // The site's quote marks, each turned its right way.
  await expect(words.getByText("“We sat down,” Ada said—“and played.”")).toBeVisible();
  const links = words.getByRole("link");
  await expect(links).toHaveCount(3);
  await expect(links.first()).toHaveAttribute("href", "https://example.com/ada");
  await expect(links.nth(1)).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=abcdefghijk&t=9s",
  );
  await expect(links.last()).toHaveAttribute("href", "https://open.spotify.com/album/x1");
  await expect(words.getByRole("heading")).toHaveText(["What comes next", "1. Ada Low Water"]);
  const won = words.getByText("Why it won.");
  await expect(won).toBeHidden();
  await words.getByText("Low Water").last().click();
  await expect(won).toBeVisible();
  await expect(words.getByRole("listitem")).toHaveText(["First song", "Second song"]);
  await expect(words.getByRole("group", { name: "2 photos" }).locator("img")).toHaveCount(2);
  // NPR's player is offered once, over the words.
  const npr = story.getByRole("link", { name: /^Hear the episode/ });
  await expect(npr).toHaveAttribute("href", "https://www.npr.org/player/embed/ada-1/ada-2");
});

test("a video in a story plays where it stands, in place of the radio", async ({ page }) => {
  await page.goto("/");
  await listenLive(page).click();
  await page.evaluate((id) => (location.hash = `#/listen/story/${id}`), STORIES[0].id);
  const story = page.locator(".story-page");
  const radio = story.locator(".player-play");
  await expect(radio).toHaveAccessibleName(/^Pause/);
  await story.getByRole("button", { name: "Play video: Ada on the porch" }).click();
  const frame = story.locator(".story-video iframe");
  await expect(frame).toHaveAttribute(
    "src",
    /^https:\/\/www\.youtube-nocookie\.com\/.*abcdefghijk/,
  );
  await expect(frame).toHaveAttribute("src", /[?&]start=9(?:&|$)/);
  await expect(radio).not.toHaveAccessibleName(/^Pause/);
  await radio.click();
  await expect(frame).toHaveCount(0);
});

test("a World Cafe story plays its episode, and a story the station's recording", async ({
  page,
}) => {
  const lastWeek = new Date(Date.now() - 7 * 86400000).toISOString().replace(/\D/g, "").slice(0, 8);
  await page.route(/program\/world-cafe\//, (route) =>
    route.fulfill({
      contentType: "text/html",
      headers: { "access-control-allow-origin": "*" },
      body: `<div data-track-url="https://media.xpn.org/archive/${lastWeek}120000_ada.mp3" data-track-title="Ada &amp; the Tides on World Cafe" data-track-guid="ada-1"></div>`,
    }),
  );
  await page.goto(NEWEST);
  const story = page.locator(".story-page");
  const player = story.getByRole("contentinfo", { name: "Archive player" });
  await story.getByRole("button", { name: /^Play: Hear the episode/ }).click();
  await expect(player.getByRole("button", { name: "Pause Ada & the Tides" })).toBeVisible();
  await story.getByRole("button", { name: /^Play: Their whole set/ }).click();
  await expect(player.getByRole("button", { name: "Pause Their whole set" })).toBeVisible();
  await expect(story.getByRole("button", { name: /^Pause: Their whole set/ })).toBeVisible();
  // Asked for by its number, as the address in the story is refused.
  await story.getByRole("button", { name: /^Play: A talk with Ada/ }).click();
  await expect(player.getByRole("button", { name: "Pause A talk with Ada" })).toBeVisible();
});

test("Read and Watch are one tab, which opens the one last shown", async ({ page }) => {
  const tab = (name) => page.getByRole("navigation").getByRole("button", { name, exact: true });
  const watching = async () => {
    await expect(page).toHaveURL(/#\/videos$/);
    await expect(page.getByRole("searchbox", { name: "Search videos" })).toBeVisible();
    await expect(tab("Discover")).toHaveAttribute("aria-current", "page");
  };
  await page.goto("/#/stories");
  await expect(tab("Discover")).toHaveAttribute("aria-current", "page");
  await page.getByLabel("Discover view").getByRole("button", { name: "Watch" }).click();
  await watching();
  await tab("Shows").click();
  await tab("Discover").click();
  await watching();
});

test("the newest story leads, then a row for each filter of xpn.org/read", async ({ page }) => {
  await page.goto("/#/stories");
  const cards = (row) => page.getByRole("region", { name: row }).locator(".story-card");
  await expect(page.locator(".video-hero:visible")).toContainText(TITLE);
  await expect(cards("WXPN Local")).toHaveText(/part 1/);
  await expect(cards("Free at Noon")).toHaveText(/part 2/);
  await expect(cards("Concert reviews")).toHaveText(/part 3/);
  // The first page of twenty, without the one that leads; the rest as its end
  // comes near.
  await expect(cards("All stories")).toHaveCount(19);
  await cards("All stories").last().focus();
  await expect(cards("All stories")).toHaveCount(22);
});

test("a row of stories that can't be loaded says so, and tries again", async ({ page }) => {
  let down = true;
  await page.route(/wp\/v2\/posts\?.*categories=89/, (route) =>
    down ? route.abort() : route.fallback(),
  );
  await page.goto("/#/stories");
  const row = page.getByRole("region", { name: "WXPN Local" });
  await expect(row.getByText("These couldn’t be loaded.")).toBeVisible();
  down = false;
  await row.getByRole("button", { name: "Try again" }).click();
  await expect(row.locator(".story-card")).toHaveText(/part 1/);
});

test("a search for stories: more of them, one, and none", async ({ page }) => {
  await page.goto("/#/stories");
  const cards = page.locator(".video-grid:visible .story-headline");
  const search = page.getByRole("searchbox", { name: "Search stories" });
  await search.fill("porch");
  await expect(cards).toHaveCount(20);
  const more = page.getByRole("button", { name: "Show more stories" });
  await more.click();
  await expect(cards).toHaveCount(22);
  await expect(more).toHaveCount(0);
  await search.fill("low water");
  await expect(cards).toHaveCount(1);
  await search.fill("high water");
  await expect(page.getByText("No matching stories")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).first().click();
  await expect(page.getByRole("region", { name: "All stories" })).toBeVisible();
});

test("the newest video leads, the others are in the rows of their sections", async ({ page }) => {
  // The station's list: World Cafe's sessions and songs, older ones without a
  // date, and further down a song with one, and what is no World Cafe video.
  const song = (id, more) => ({ id, name: `Song ${id} on World Cafe`, duration: 200000, ...more });
  const old = (_, i) =>
    song(String(20 + i), { custom_fields: { vuhaus_video_id: String(99 - i) } });
  const list = [
    ...VIDEOS,
    ...Array.from({ length: 42 }, old),
    song("8", { published_at: "2026-01-02T00:00:00Z" }),
    { id: "7", name: "Ada & the Tides - Free At Noon Concert" },
  ];
  await page.route(/playlists\/1874727417810648125/, (route) => {
    const [from, count] = ["offset", "limit"].map((name) =>
      Number(new URL(route.request().url()).searchParams.get(name)),
    );
    return json(route, { videos: list.slice(from, from + count) });
  });
  await page.goto("/#/videos");
  const row = (name) => page.getByRole("region", { name, exact: true });
  await expect(page.locator(".video-hero:visible")).toContainText("Artist 0");
  const sessions = row("World Cafe sessions").locator(".video-card");
  await sessions.last().focus(); // a phone gets the rest as the row's end comes near
  await expect(sessions).toHaveCount(VIDEOS.length - 1);
  await row("Free at Noon").scrollIntoViewIfNeeded();
  await expect(row("Free at Noon").locator(".video-card")).toHaveText(/Ada & the Tides/);
  // The song with a date has come in before the others, and is in sight.
  const [newer] = await row("World Cafe highlights").locator(".video-card").all();
  await expect(newer).toHaveText(/Song 8/);
  await expect(newer).toBeInViewport({ ratio: 0.9 });
  // With all of them read, a section that has none isn't there.
  await expect(row("Homegrown")).toHaveCount(0);
  await row("Free at Noon").getByRole("button").click();
  await expect(page.locator(".watch-bar")).toContainText("Free at Noon");
  await page.goBack();
  await page.getByRole("searchbox", { name: "Search videos" }).fill("ada");
  await expect(page.locator(".video-grid:visible .video-card")).toHaveText(/Ada & the Tides/);
});

test("a saved story can be read with no signal", async ({ page }) => {
  await page.goto(NEWEST);
  await page.locator(".story-bar").getByRole("button", { name: /^Save/ }).click();
  // Nothing of it is left but what was saved.
  await page.route(/wp-json\/wp\/v2\/posts/, (route) => route.abort());
  await page.evaluate(() => localStorage.removeItem("xpn.stories.cache"));
  await page.goto("/#/favorites");
  await page.reload();
  await page.getByLabel("Favorites category").getByRole("button", { name: "Read" }).click();
  await page.locator(".saved-video .story-card").click();
  const story = page.getByRole("dialog", { name: TITLE });
  await expect(story.getByText("The Tides wrote Low Water on a porch.")).toBeVisible();
});

test("a linked story that can't be loaded says so, or that it is gone", async ({ page }) => {
  let down = true;
  await page.route(/wp-json\/wp\/v2\/posts\/\d+/, (route) =>
    down ? route.abort() : route.fallback(),
  );
  // Not one of the newest, so it is asked for by its id.
  await page.goto(`/#/stories/story/${STORIES.at(-1).id}`);
  const story = page.locator(".story-page");
  await expect(story.getByText("This story couldn’t be loaded")).toBeVisible();
  down = false;
  await story.getByRole("button", { name: "Try again" }).click();
  await expect(story.getByRole("heading", { name: /part 22$/ })).toBeVisible();
  await page.goto("/#/stories/story/1");
  await expect(story.getByText("This story is no longer on xpn.org")).toBeVisible();
});

test("closing the show of an episode opened over a story goes back to the story", async ({
  page,
  isMobile,
}) => {
  await page.goto("/#/shows");
  await page.getByLabel("Browse shows").getByRole("button", { name: "Archive" }).click();
  await page
    .getByRole("button", { name: /^Play Sleepy Hollow, / })
    .first()
    .click();
  await page.goto("/#/stories");
  await page.locator(".story-card").first().click();
  const story = page.locator(".story-page");
  await story.locator(".player-track").click();
  // A phone's mini player opens the full one first.
  if (isMobile) await page.getByRole("button", { name: "About this episode" }).click();
  const show = page.locator(".show-dialog");
  await show.getByRole("button", { name: /^All about/ }).click();
  await show.getByRole("button", { name: /^Close/ }).click();
  await expect(show).toHaveCount(0);
  await expect(page).toHaveURL(/#\/stories\/story\/\d+$/);
  await expect(story).toBeVisible();
  await page.goBack();
  await expect(story).toHaveCount(0);
});

test("a recording in WordPress's older player can be heard", async ({ page }) => {
  const rendered =
    '<p>Hello.</p><audio class="wp-audio-shortcode" controls><source type="audio/mpeg" ' +
    'src="https://media.xpn.org/a.mp3?_=1"><a href="https://media.xpn.org/a.mp3">a.mp3</a></audio>';
  await page.route(/posts\/77\b/, (route) =>
    json(route, { ...STORIES[1], id: 77, content: { rendered } }),
  );
  await page.goto("/#/stories/story/77");
  const story = page.locator(".story-page");
  await story.getByRole("button", { name: "Play: Listen" }).click();
  await expect(story.getByRole("contentinfo", { name: "Archive player" })).toBeVisible();
  await expect(story.getByRole("button", { name: "Pause: Listen" })).toBeVisible();
});

test("a story there is no room for says so, and leaves room for a song", async ({ page }) => {
  await page.goto(NEWEST);
  const heart = page.locator(".story-bar").getByRole("button", { name: /^Save/ });
  await expect(heart).toBeVisible();
  // Room for a few songs, not for a story and the spare room it leaves.
  await page.evaluate(() => {
    let size = 0;
    for (let step = 2 ** 23; step >= 1; step /= 2) {
      try {
        localStorage.setItem("full", "x".repeat(size + step));
        size += step;
      } catch {
        // too much: a smaller step
      }
    }
    localStorage.setItem("full", "x".repeat(size - 5000));
  });
  await heart.click();
  await expect(page.getByText("Favorites is full.")).toBeVisible();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await page.goto("/#/listen");
  const song = page.locator(".now-stage").getByRole("button", { name: /^Save / });
  await song.click();
  await expect(song).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(song).toHaveAttribute("aria-pressed", "true");
});

test("a shelf has arrows only when there is more of it to see", async ({ page, isMobile }) => {
  test.skip(isMobile, "a finger swipes: no arrows");
  await page.goto("/#/stories");
  const arrows = (name) =>
    page.locator(".shelf", { has: page.getByRole("heading", { name }) }).locator(".shelf-arrows");
  await expect(arrows("All stories")).toBeVisible();
  await expect(arrows("WXPN Local")).toBeHidden();
});

test("story videos in lazy-loaded, Gutenberg, Elementor and lite embeds play one at a time", async ({
  page,
}) => {
  const source = {
    ...STORIES[0],
    content: {
      rendered: `
    <figure><iframe src="about:blank" data-lazy-src="https://www.youtube.com/embed/abcdefghijk" title="Lazy video"></iframe></figure>
    <figure class="wp-block-embed-youtube"><div class="wp-block-embed__wrapper">https://youtu.be/lmnopqrstuv</div></figure>
    <div data-settings='{"youtube_url": "https://www.youtube.com/shorts/12345678901"}'></div>
    <figure><lite-youtube videoid="abcdefghijk" playlabel="Repeating video"></lite-youtube></figure>
    <p>https://youtu.be/12345678902</p>
    <figure class="wp-block-embed-youtube"><iframe src="https://www.youtube.com/embed/videoseries?list=PLsampleplaylist123" title="Sample playlist"></iframe></figure>
    <p>Read <a href="https://youtu.be/12345678903">this ordinary link</a>.</p>`,
    },
  };
  await page.route(/wp-json\/wp\/v2\/posts/, async (route) => {
    const { pathname } = new URL(route.request().url());
    return json(route, pathname.endsWith(`/${source.id}`) ? source : [source]);
  });
  await page.goto(NEWEST);
  const story = page.locator(".story-page");
  await expect(story.locator(".story-video")).toHaveCount(6);
  await expect(story.getByRole("link", { name: "this ordinary link" })).toBeVisible();
  await story.getByRole("button", { name: "Play video: Lazy video" }).click();
  await expect(story.locator(".story-video iframe")).toHaveCount(1);
  await story.getByRole("button", { name: "Play video: Repeating video" }).click();
  await expect(story.locator(".story-video iframe")).toHaveCount(1);
  await expect(story.locator(".story-video").nth(3).locator("iframe")).toHaveCount(1);
  await story.getByRole("button", { name: "Play playlist: Sample playlist" }).click();
  await expect(story.locator(".story-video iframe")).toHaveCount(1);
  await expect(story.locator(".story-video iframe")).toHaveAttribute(
    "src",
    /videoseries\?list=PLsampleplaylist123/,
  );
});

test("iPhone story videos use the native YouTube player with the original timestamp", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.webkit = { messageHandlers: { bridge: {} } };
    window.sent = [];
    window.Capacitor = {
      PluginHeaders: [
        { name: "YouTubePlayer", methods: [{ name: "open", rtype: "promise" }] },
        { name: "CapacitorHttp", methods: [{ name: "get", rtype: "promise" }] },
      ],
      nativePromise: async (plugin, method, options) => {
        if (plugin === "CapacitorHttp") {
          const response = await fetch(options.url);
          return { status: response.status, data: await response.text() };
        }
        window.sent.push([plugin, options]);
      },
    };
  });
  const source = {
    ...STORIES[0],
    content: {
      rendered:
        STORIES[0].content.rendered.replace(
          "?start=9",
          "?start=9&list=PLsampleplaylist123&index=4",
        ) +
        '<iframe src="https://www.youtube.com/embed/videoseries?list=PLsampleplaylist123" title="Sample playlist"></iframe>',
    },
  };
  await page.route(/wp-json\/wp\/v2\/posts/, (route) => {
    return json(
      route,
      new URL(route.request().url()).pathname.endsWith(`/${source.id}`) ? source : [source],
    );
  });
  await page.goto(NEWEST);
  const story = page.locator(".story-page");
  await story.getByRole("button", { name: "Play video: Ada on the porch" }).click();
  await expect
    .poll(() => page.evaluate(() => window.sent))
    .toContainEqual([
      "YouTubePlayer",
      expect.objectContaining({
        videoId: "abcdefghijk",
        startSeconds: 9,
        playlistId: "PLsampleplaylist123",
        index: 4,
        sessionId: expect.any(String),
      }),
    ]);
  await story.getByRole("button", { name: "Play playlist: Sample playlist" }).click();
  await expect
    .poll(() => page.evaluate(() => window.sent))
    .toContainEqual([
      "YouTubePlayer",
      expect.objectContaining({ playlistId: "PLsampleplaylist123", sessionId: expect.any(String) }),
    ]);
  await expect(story.locator(".story-video iframe")).toHaveCount(0);
  await expect(story.getByRole("heading", { name: TITLE, level: 2 })).toBeVisible();
});

test("Gutenberg caption links remain separate, queue context stays intact and collapsing details stops playback", async ({
  page,
}) => {
  const source = {
    ...STORIES[0],
    content: {
      rendered: `
    <figure class="wp-block-embed-youtube"><div class="wp-block-embed__wrapper">https://youtu.be/abcdefghijk?list=PLsampleplaylist123&index=4&t=19s</div><figcaption>See <a href="https://example.org/other">the interview</a>.</figcaption></figure>
    <details><summary>Song list</summary><iframe src="https://www.youtube.com/embed/videoseries?list=PLsampleplaylist123" title="Sample playlist"></iframe></details>`,
    },
  };
  await page.route(/wp-json\/wp\/v2\/posts/, (route) =>
    json(
      route,
      new URL(route.request().url()).pathname.endsWith(`/${source.id}`) ? source : [source],
    ),
  );
  await page.goto("/");
  await listenLive(page).click();
  await page.goto(NEWEST);
  const story = page.locator(".story-page");
  await expect(story.getByRole("link", { name: "the interview" })).toHaveAttribute(
    "href",
    "https://example.org/other",
  );
  await expect(story.getByRole("link", { name: "Open in YouTube" }).first()).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=abcdefghijk&t=19s&list=PLsampleplaylist123&index=4",
  );
  await story.getByRole("button", { name: "Play video", exact: true }).click();
  await expect(story.locator(".story-video iframe")).toHaveAttribute(
    "src",
    /&start=19&list=PLsampleplaylist123&index=4$/,
  );
  await story.locator("summary").click();
  await story.getByRole("button", { name: "Play playlist: Sample playlist" }).click();
  await expect(story.locator("details iframe")).toHaveCount(1);
  await story.locator("summary").click();
  await expect(story.locator("details iframe")).toHaveCount(0);
  await expect(story.locator(".story-video iframe")).toHaveCount(0);
  await expect(story.getByText("The radio paused for the video.")).toBeVisible();
});
