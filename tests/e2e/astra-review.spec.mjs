import { test, expect, routeListings, json, EVENTS, SONGS, settle } from "./fixtures.mjs";

test("browser Back dismisses Connect first, then full player, and restores page scrolling", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.goto("/#/shows");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByLabel("Browse shows").getByRole("button", { name: "All shows" }).click();
  const player = page.locator(".full-player");
  await settle(page);
  await page.getByRole("contentinfo", { name: "Radio player" }).locator(".player-track").click();
  await expect(player).toBeVisible();
  await player
    .getByRole("button", { name: /AirPlay|Connect|Play on another device|Speakers/ })
    .click();
  const connect = page.getByRole("dialog", { name: "Connect" });
  await expect(connect).toBeVisible();
  await page.goBack();
  await expect(connect).toHaveCount(0);
  await expect(player).toBeVisible();
  await page.goBack();
  await expect(player).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test("a route change closing both player sheets releases the scroll lock", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await routeListings(page);
  await page.goto("/#/shows");
  await settle(page);
  await page.getByRole("contentinfo", { name: "Radio player" }).locator(".player-track").click();
  await page.locator(".full-player .full-output").click();
  await expect(page.getByRole("dialog", { name: "Connect" })).toBeVisible();
  await page.evaluate(() => (location.hash = "#/stories"));
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test("the alarm cannot look armed with no repeat days", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("xpn.alarm.v1", JSON.stringify({ enabled: true, repeatDays: [1] })),
  );
  await page.goto("/#/settings");
  const monday = page.getByRole("button", { name: "Monday", exact: true });
  await expect(monday).toHaveAttribute("aria-pressed", "true");
  await monday.click();
  await expect(monday).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Tuesday", exact: true }).click();
  await monday.click();
  await expect(monday).toHaveAttribute("aria-pressed", "false");
});

test("a concert alert does not replace the first save action under the finger", async ({
  page,
}) => {
  await routeListings(page);
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(/wp-json\/tribe\/events/, async (route) => {
    await wait;
    await json(route, { events: EVENTS, total: EVENTS.length, total_pages: 1 });
  });
  await page.goto("/#/listen");
  await page
    .locator(".hero-keys")
    .getByRole("button", { name: `Save ${SONGS[0][0]}` })
    .click();
  const toast = page.locator(".toast:visible");
  await expect(toast).toContainText("Saved to Favorites");
  release();
  // Give the entire mocked calendar time to settle before tapping View.
  await page.waitForTimeout(700);
  await expect(toast).toContainText("Saved to Favorites");
  await toast.getByRole("button", { name: "View" }).click();
  await expect(page).toHaveURL(/#\/favorites$/);
  await expect(toast).toContainText("Waxahatchee");
});

test("Listen exposes a play control when the hero is scrolled under the status bar", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 390, height: 844 });
  await routeListings(page);
  await page.goto("/#/listen");
  await page.addStyleTag({
    content: ":root { --safe-area-inset-top: 47px; --safe-area-inset-bottom: 34px; }",
  });
  await expect(page.locator(".hero-play")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-hero-visible", "");
  await settle(page);
  // Ensure the test has enough scroll range regardless of the short fixture playlist.
  await page.evaluate(() => {
    document.querySelector(".page-content").style.paddingBottom = "120vh";
    const key = document.querySelector(".now-controls");
    window.scrollBy(0, key.getBoundingClientRect().top - 10);
  });
  await expect
    .poll(() => page.locator(".now-controls").evaluate((el) => el.getBoundingClientRect().top))
    .toBeLessThan(30);
  await expect(page.locator("html")).not.toHaveAttribute("data-hero-visible", "");
  await expect(page.locator(".player-bar")).toBeVisible();
});

test("native iOS text sizing scales layout as well as fonts", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    window.webkit = { messageHandlers: { bridge: {} } };
    window.Capacitor = {
      PluginHeaders: [{ name: "TextZoom", methods: [{ name: "getPreferred", rtype: "promise" }] }],
      nativePromise: async (name, method) =>
        name === "TextZoom" && method === "getPreferred" ? { value: 1.5 } : {},
      nativeCallback: async () => {},
    };
  });
  await routeListings(page);
  await page.goto("/#/favorites");
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe("24px");
  for (const route of [
    "shows",
    "concerts",
    "favorites",
    "stories",
    "videos",
    "settings",
    "listen",
  ]) {
    await page.goto("/#/" + route);
    const toolbar = page.locator(".toolbar:visible");
    if (await toolbar.count()) await expect(toolbar).toBeVisible();
    const result = await page.evaluate(() => ({
      overall: document.documentElement.scrollWidth <= innerWidth + 1,
      overflow: [...document.querySelectorAll("main button")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width > 0 &&
            r.height > 0 &&
            (r.left < -1 || r.right > innerWidth + 1) &&
            !el.closest(".shelf-track, .shelf, .sr-only")
          );
        })
        .map((el) => el.textContent.trim() || el.getAttribute("aria-label")),
    }));
    expect(result, route).toEqual({ overall: true, overflow: [] });
  }
});

test("large text leaves the day names and station mark inside their own space", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/shows");
  await page.evaluate(() => (document.documentElement.style.fontSize = "32px"));
  const days = page.getByRole("group", { name: "Schedule day" }).locator("button");
  await expect(days).toHaveCount(7);
  expect(
    await days.evaluateAll((buttons) =>
      buttons.every((b) => {
        const text = document.createRange();
        text.selectNodeContents(b);
        const box = b.getBoundingClientRect(),
          label = text.getBoundingClientRect();
        return label.left >= box.left - 1 && label.right <= box.right + 1;
      }),
    ),
  ).toBe(true);
  const mark = page.locator(".player-bar .station-mark");
  await expect(mark).toBeVisible();
  expect(await mark.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("larger text fits the alarm clock and detail page actions", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 320, height: 568 });
  await routeListings(page);
  await page.addInitScript(() => (document.documentElement.style.fontSize = "32px"));
  await page.goto("/#/shows/show/worldcafe");
  const show = page.getByRole("dialog", { name: "World Cafe" });
  await expect(show.getByRole("button", { name: "More videos" })).toBeVisible();
  expect(await show.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.goto("/#/settings");
  await page.getByRole("switch", { name: "Radio alarm" }).click();
  const time = page.locator(".alarm-time-display");
  await expect(time).toBeVisible();
  expect(await time.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.goto("/#/videos/video/6400000000000");
  const bar = page.locator(".watch-bar");
  await expect(bar).toBeVisible();
  expect(
    await bar.evaluate((el) => {
      const label = el.querySelector("span:last-child");
      return label.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom + 1;
    }),
  ).toBe(true);
  const channel = page.locator(".watch-channel");
  await expect(channel).toBeVisible();
  expect(await channel.locator("strong").evaluate((el) => el.clientWidth)).toBeGreaterThan(100);
});
