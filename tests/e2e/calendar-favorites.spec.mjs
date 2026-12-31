import { test, expect, routeListings, json, EVENTS } from "./fixtures.mjs";
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await routeListings(page);
});
const feed = /wp-json\/tribe\/events/;
async function incomplete(page) {
  await page.route(feed, (r) =>
    new URL(r.request().url()).searchParams.get("page") === "2"
      ? r.abort()
      : json(r, { events: EVENTS.slice(0, 1), total_pages: 2, total: 3 }),
  );
}
test("A search on a partial calendar keeps retry and the search", async ({ page }) => {
  await incomplete(page);
  await page.goto("/#/concerts");
  await expect(page.getByText("Some concerts couldn’t load", { exact: false })).toBeVisible();
  const input = page.getByPlaceholder("Search concerts");
  await input.fill("Big Thief");
  await expect(page.locator(".concert-row")).toHaveCount(0);
  await routeListings(page);
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible({ timeout: 6000 });
  await retry.click();
  await expect(input).toHaveValue("Big Thief");
  await expect(page.locator(".concert-row")).toContainText("Big Thief");
});
test("A partial refresh does not declare a linked concert gone", async ({ page }) => {
  await page.goto("/#/concerts");
  await expect(page.locator(".concert-row")).toHaveCount(3);
  await incomplete(page);
  await page.evaluate(() => (location.hash = "#/concerts/concert/9876"));
  const sheet = page.getByRole("dialog", { name: "Concert" });
  await expect(sheet).toBeVisible();
  await expect(sheet).not.toContainText("Loading this concert");
  await expect(sheet).toContainText("couldn’t be loaded", { timeout: 6000 });
  await routeListings(page);
  await sheet.getByRole("button", { name: "Try again" }).click();
  await expect(sheet).toContainText("no longer listed");
});
test("Empty Favorites leaves the action above the player at large type", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/#/favorites");
  await page.evaluate(() => (document.documentElement.style.fontSize = "22px"));
  const action = page.locator(".empty-link");
  await expect(action).toBeVisible();
  await expect
    .poll(
      async () => {
        const a = await action.boundingBox(),
          b = await page.locator(".player-bar").boundingBox();
        return b.y - a.y - a.height;
      },
      { timeout: 6000 },
    )
    .toBeGreaterThanOrEqual(8);
});
test("Sharing filtered favorites sends only visible songs", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "share", {
      value: async ({ text }) => {
        window.sharedText = text;
      },
    }),
  );
  await page.goto("/");
  const hearts = page.locator(".recent-panel .track-row button.icon-button");
  await hearts.nth(0).click();
  await hearts.nth(1).click();
  await page.evaluate(() => (location.hash = "#/favorites"));
  await expect(page.locator(".saved-songs .track-row")).toHaveCount(2);
  await page.getByPlaceholder("Search saved songs").fill("Pavement");
  await expect(page.locator(".saved-songs .track-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Share 1 matching song" }).click();
  const sent = await page.evaluate(() => window.sharedText);
  expect(sent).toContain("Pavement");
  expect(sent).not.toContain("Lorelei");
  await page.getByPlaceholder("Search saved songs").fill("");
  await page.getByRole("button", { name: "Share your saved songs" }).click();
  expect(await page.evaluate(() => window.sharedText)).toContain("Lorelei");
});
test("An open calendar drops yesterday at Eastern midnight", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-31T23:59:45-05:00") });
  await page.route(feed, (r) =>
    json(r, {
      events: EVENTS.slice(0, 2).map((event, i) => ({
        ...event,
        start_date_details: i
          ? { year: "2027", month: "01", day: "01" }
          : { year: "2026", month: "12", day: "31" },
      })),
      total_pages: 1,
    }),
  );
  await page.goto("/#/concerts");
  await expect(page.locator(".concert-row")).toHaveCount(2);
  await page.clock.fastForward(30000);
  await expect(page.locator(".concert-row")).toHaveCount(1, { timeout: 6000 });
  await expect(page.locator(".concert-row")).toContainText("Friko");
  // Its heading too: the new day is today now.
  await expect(page.locator(".day-date")).toHaveText(/^Today/);
});
