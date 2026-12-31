// What the December 31 review found on the screens, each kept from coming back.
import { test, expect, routeListings, eastern, json, VIDEOS } from "./fixtures.mjs";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await routeListings(page);
});
async function playEpisode(page) {
  await page.goto("/#/shows");
  await page.getByLabel("Browse shows").getByText("Archive").click();
  await page.getByRole("button", { name: /^Play Sleepy Hollow, Sunday/ }).click();
  await expect(page.locator('.player-bar[data-source="episode"]')).toBeVisible();
}
const go = (page, hash) => page.evaluate((to) => (location.hash = to), hash);
const visibleSearch = (page) => page.getByRole("searchbox").locator("visible=true");

for (const [width, height] of [
  [320, 568],
  [375, 667],
  [390, 844],
  [844, 390],
]) {
  test(`Listen's keys are clear of an episode's player at ${width} by ${height}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "a phone's");
    await page.setViewportSize({ width, height });
    await playEpisode(page);
    await go(page, "#/listen");
    const bar = page.locator('.player-bar[data-source="episode"]');
    for (const keys of [".hero-play", ".hero-keys"]) {
      const row = page.locator(`.now-controls ${keys}`);
      await expect
        .poll(async () => {
          const [b, k] = [await bar.boundingBox(), await row.boundingBox()];
          return b.y - k.y - k.height;
        })
        .toBeGreaterThanOrEqual(8);
    }
    // And a tap in the middle of it is the station's.
    await page.locator(".hero-play").click({ timeout: 3000 });
    await expect(bar).toHaveCount(0);
  });
}

test("the first save's View opens the list it is in", async ({ page }) => {
  await page.goto("/#/concerts");
  const save = page.getByRole("button", { name: "Save Waxahatchee concert" }).first();
  await save.click();
  await page.locator(".toast-action").first().click();
  const lists = page.getByLabel("Favorites category");
  await expect(lists.getByText("Concerts")).toHaveAttribute("aria-pressed", "true");
  const saved = page.getByRole("region", { name: "Favorites" });
  await expect(saved.getByText(/Union Transfer/).first()).toBeVisible();
  // A list chosen since stays chosen on the next visit, and a venue is found.
  await visibleSearch(page).fill("transfer union");
  await expect(saved.getByText(/Union Transfer/).first()).toBeVisible();
  await lists.getByText("Songs").click();
  await go(page, "#/shows");
  await go(page, "#/favorites");
  await expect(lists.getByText("Songs")).toHaveAttribute("aria-pressed", "true");
});

test("a saved song names the station it was heard on", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "XPN2", exact: true }).locator("visible=true").click();
  await page.locator(".recent-panel .track-row button.icon-button").first().click();
  const kept = await page.evaluate(() =>
    Object.values(JSON.parse(localStorage.getItem("xpn.favorites.v1")).songs),
  );
  expect(kept[0].streamId).toBe("xpn2");
  expect(kept[0].at).toBeGreaterThan(0);
});

test("a corrected album reaches Listen", async ({ page }) => {
  let album = "First album";
  const timeslice = eastern(Date.now() - 60000);
  await page.route(/playlist\/json\//, (r) =>
    json(r, [{ timeslice, artist: "Artist", song: "Test title", album }]),
  );
  await page.goto("/");
  await expect(page.locator(".now-artist")).toContainText(album);
  album = "Corrected album";
  await page.evaluate(() => window.dispatchEvent(new Event("wxpn:refresh-playlist")));
  await expect(page.locator(".now-artist")).toContainText(album);
});

test("a playlist that can't be read says so, and can be tried again", async ({ page }) => {
  let down = true;
  const songs = [1, 5].map((minutes) => ({
    timeslice: eastern(Date.now() - minutes * 60000),
    artist: "Artist",
    song: `Song ${minutes}`,
  }));
  await page.route(/playlist\/json\//, (r) => (down ? r.abort() : json(r, songs)));
  await page.goto("/");
  const recent = page.locator(".recent-panel");
  await expect(page.locator(".now-note")).toContainText("unavailable");
  await expect(recent).toContainText("Couldn’t load recently played");
  down = false;
  await recent.getByRole("button", { name: "Try again" }).click();
  await expect(recent).toContainText("Song 5");
  await expect(page.locator(".now-note")).toBeEmpty();
  // Down again, the songs stay, with when they were read.
  down = true;
  await page.evaluate(() => window.dispatchEvent(new Event("wxpn:refresh-playlist")));
  await expect(recent).toContainText(/Last updated \d/);
  await expect(recent).toContainText("Song 5");
});

test("a video search that couldn't read every list says so", async ({ page }) => {
  let down = true;
  await page.route(/edge\.api\.brightcove\.com/, (r) => {
    const { searchParams } = new URL(r.request().url());
    const offset = Number(searchParams.get("offset") || 0);
    if (offset && down)
      return r.fulfill({ status: 500, headers: { "access-control-allow-origin": "*" } });
    const video = (i, artist) => ({
      ...VIDEOS[0],
      id: String(6400000000000 + i),
      name: `${artist} - World Cafe | Studio Session`,
    });
    if (offset) return json(r, { videos: [video(999, "Zebra")] });
    const limit = Number(searchParams.get("limit"));
    return json(r, { videos: Array.from({ length: limit }, (_, i) => video(i, `Artist ${i}`)) });
  });
  await page.goto("/#/videos");
  await visibleSearch(page).fill("Zebra");
  await expect(page.getByText("Couldn’t search all videos")).toBeVisible();
  down = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".videos").getByText("Zebra").first()).toBeVisible();
});

test("a link to a concert that isn't listed says so, and one that failed can be tried again", async ({
  page,
}) => {
  await page.goto("/#/concerts/concert/99999");
  const sheet = page.getByRole("dialog", { name: "Concert" });
  await expect(sheet).toContainText("no longer listed");
  await sheet.getByRole("button", { name: "See all concerts" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/#\/concerts$/);

  await page.evaluate(() => localStorage.clear());
  await page.route(/wp-json\/tribe\/events/, (r) => r.abort());
  await page.goto("/?again#/concerts/concert/100");
  await expect(sheet).toContainText("couldn’t be loaded");
  await page.unroute(/wp-json\/tribe\/events/);
  await routeListings(page);
  await sheet.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("dialog", { name: "Waxahatchee" })).toBeVisible();
});

test("Clear filters leaves the search as typed", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a phone's");
  await page.goto("/#/concerts");
  await visibleSearch(page).fill("Waxahatchee");
  await page.getByRole("button", { name: /^Filters/ }).click();
  const sheet = page.getByRole("dialog", { name: "Filters" });
  await expect(sheet.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Next 7 days" }).click();
  await sheet.getByRole("button", { name: "Clear filters" }).click();
  await sheet.getByRole("button", { name: /^Show/ }).click();
  await expect(visibleSearch(page)).toHaveValue("Waxahatchee");
});

test("Start listening starts the radio; closing the welcome doesn't", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("xpn.onboarded"));
  const key = page.locator(".hero-play");
  await page.goto("/");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(key).toContainText("Listen live");
  await page.goto("/?again");
  await page.getByRole("button", { name: "Start listening" }).click();
  await expect(key).toContainText(/Pause|Tuning in/);
});

test("Settings sends the episode that is playing to another device", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a laptop opens the system's own list");
  await playEpisode(page);
  await go(page, "#/settings");
  await page.locator("main").getByRole("button", { name: "Play on another device" }).click();
  await expect(page.locator(".output-sheet")).toContainText("October");
});

test("with videos switched off, a video's link opens the screen under it", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("xpn.remote-config", JSON.stringify({ off: ["videos"] })),
  );
  await page.goto(`/#/listen/video/${VIDEOS[0].id}`);
  await expect(page).toHaveURL(/#\/listen$/);
  await expect(page.getByText("Videos aren’t available right now.")).toBeVisible();
  await expect(page.locator(".watch-title, iframe")).toHaveCount(0);
});
