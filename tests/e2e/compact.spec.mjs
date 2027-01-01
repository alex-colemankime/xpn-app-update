import { test, expect, settle, EVENTS, routeListings, json, eastern } from "./fixtures.mjs";
test("Listen keeps both rows above the tabs when text is enlarged", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Exercise the two-host credit that exposed the short-screen overflow,
  // rather than depending on whichever show happens to be on during CI.
  const now = Date.parse("2026-12-31T23:09:00-05:00");
  await page.clock.setFixedTime(now);
  await page.route(/playlist\/json\/\d{4}-\d\d-\d\d\.json/, (route) =>
    json(route, [
      { song: "Just Another Moment", artist: "Michael Kiwanuka", timeslice: eastern(now - 60000) },
    ]),
  );
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await expect(page.locator(".now-info h2")).toHaveText("Just Another Moment");
  await expect(page.locator(".on-air-open")).toHaveAccessibleName(/Abdur Rahman & Amber Miller/);
  await page.evaluate(() => (document.documentElement.style.fontSize = "22px"));
  await settle(page);
  await expect
    .poll(async () => {
      const r = await page.locator(".now-controls").boundingBox();
      return (await page.locator(".mobile-nav").boundingBox()).y - r.y - r.height;
    })
    .toBeGreaterThan(0);
  await expect(page.locator("html")).toHaveAttribute("data-hero-visible", "");
  await page.locator('.hero-key[aria-label="Play on another device"]').click({ timeout: 3000 });
  await expect(page.locator(".output-sheet")).toBeVisible();
});
test("Empty Favorites action clears the player in landscape", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto("/#/favorites");
  await expect(page.locator(".empty-link")).toBeVisible();
  await expect
    .poll(async () => {
      const r = await page.locator(".empty-link").boundingBox();
      return (await page.locator(".player-bar").boundingBox()).y - r.y - r.height;
    })
    .toBeGreaterThanOrEqual(8);
});
test("The full week fits and the show hosts have room at large type", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/#/shows");
  await page.evaluate(() => (document.documentElement.style.fontSize = "22px"));
  const days = page.locator(".days button");
  await expect(days).toHaveCount(7);
  await settle(page);
  expect(
    await days.evaluateAll((els) =>
      els.every((e) => e.offsetTop === els[0].offsetTop && e.scrollWidth <= e.clientWidth + 1),
    ),
  ).toBe(true);
  await page.evaluate(() => (location.hash = "#/shows/show/worldcafe"));
  const hosts = page.locator(".show-hosts");
  await expect(hosts).toBeVisible();
  expect((await hosts.boundingBox()).width).toBeGreaterThan(210);
});
test("A long concert title scrolls clear of Tickets", async ({ page }) => {
  const previous = EVENTS[0].title;
  try {
    EVENTS[0].title =
      "The Philadelphia Orchestra and the Very Special Guests of World Cafe with the Philadelphia All Stars at the Mann Center for the Performing Arts";
    await routeListings(page);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/#/concerts");
    await page.evaluate(() => (document.documentElement.style.fontSize = "22px"));
    await page.locator(".concert-open").first().click();
    const sheet = page.locator(".concert-sheet");
    await expect(sheet).toBeVisible();
    await settle(page);
    await sheet.evaluate((e) => (e.scrollTop = e.scrollHeight));
    await sheet.getByRole("link", { name: "Tickets" }).click({ trial: true, timeout: 5000 });
  } finally {
    EVENTS[0].title = previous;
  }
});
test("Landscape keeps Donate and the AirPlay label fully in view", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.webkitShowPlaybackTargetPicker = () => {};
    Object.defineProperty(navigator, "userAgent", { value: "iPhone" });
  });
  await page.setViewportSize({ width: 568, height: 320 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const donate = page.locator(".sidebar-donate");
  await expect(donate).toBeVisible();
  const d = await donate.boundingBox();
  expect(d.y + d.height).toBeLessThanOrEqual(320);
  await page.locator(".now-controls .hero-play").click();
  await page.locator('.hero-key[aria-label="Play on another device"]').click();
  const picker = page.locator(".output-system");
  await expect(picker).toContainText("AirPlay");
  await expect(page.locator(".output-now[data-on]")).toBeVisible();
  await settle(page);
  const b = await picker.boundingBox(),
    sheet = await page.locator(".output-sheet").boundingBox();
  expect(b.y + b.height).toBeLessThanOrEqual(sheet.y + sheet.height - 4);
});
