import {
  test,
  expect,
  routeListings,
  json,
  EVENTS,
  SONGS,
  settle,
  eastern,
  VIDEOS,
} from "./fixtures.mjs";

test("changing a snoozed alarm cancels the old occurrence and rings the new one", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-10-23T06:59:00-04:00") });
  await page.goto("/#/settings");
  await page.getByRole("switch", { name: "Radio alarm" }).click();
  await page.clock.runFor(75_000);
  const ring = page.getByRole("dialog", { name: "Radio alarm" });
  await expect(ring).toBeVisible();
  await ring.getByRole("button", { name: "Snooze 10 min" }).click();
  await expect(page.getByText(/Snoozed until/)).toBeVisible();
  await page.locator("#alarm-time").fill("07:05");
  await expect(page.getByText(/Snoozed until/)).toHaveCount(0);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("xpn.alarm.v1")).snoozeUntil),
  ).toBe(0);
  await page.clock.runFor("05:00");
  await expect(ring).toContainText("7:05");
  await ring.getByRole("button", { name: "Stop" }).click();
  await page.clock.runFor("06:00");
  await expect(ring).toHaveCount(0);
});

test("the calendar menu fits large screens and dismisses when focus moves past it", async ({
  page,
}) => {
  await routeListings(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [
    [820, 1180],
    [1440, 900],
    [1024, 650],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/#/concerts");
    await page.locator(".concert-open").first().click();
    if (width === 1024)
      await page.evaluate(() => (document.documentElement.style.fontSize = "24px"));
    const sheet = page.locator(".concert-sheet");
    await sheet.getByRole("button", { name: "Add to calendar" }).click();
    const menu = sheet.locator(".popover-menu:popover-open");
    await expect(menu).toBeVisible();
    await settle(page);
    const r = await menu.boundingBox();
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(width + 1);
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.y + r.height).toBeLessThanOrEqual(height + 1);
    await menu.getByRole("link", { name: "Google Calendar" }).focus();
    await page.keyboard.press("Tab");
    await expect(menu).toHaveCount(0);
    await expect(sheet.getByRole("link", { name: "Tickets" })).toBeFocused();
    await sheet.getByRole("button", { name: "Close" }).click();
  }
});

test("reverse keyboard navigation in Watch clears the pinned video", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await routeListings(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/#/videos/video/${VIDEOS[0].id}`);
  const more = page.getByRole("button", { name: "Show more videos" });
  await expect(more).toBeVisible();
  await more.focus();
  for (let n = 0; n < 3; n++) {
    await page.keyboard.press("Shift+Tab");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const el = document.activeElement,
            player = document.querySelector(".watch-player");
          return el.getBoundingClientRect().top >= player.getBoundingClientRect().bottom - 1;
        }),
      )
      .toBe(true);
  }
});

test("first-save feedback on a landscape concert sheet leaves Tickets reachable", async ({
  page,
}) => {
  await routeListings(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/#/concerts");
  await page.locator(".concert-open").first().click();
  const sheet = page.locator(".concert-sheet");
  await sheet.getByRole("button", { name: /^Save/ }).click();
  await expect(sheet.locator(".toast")).toContainText("Saved to Favorites");
  await expect(sheet.locator(".toast")).toBeInViewport({ ratio: 0.9 });
  const tickets = sheet.getByRole("link", { name: "Tickets" });
  await tickets.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      tickets.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    )
    .toBe(true);
});

test("a queued concert alert is discarded when the last matching song is removed", async ({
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
  const save = page.locator(".hero-keys").getByRole("button", { name: `Save ${SONGS[0][0]}` });
  await save.click();
  await expect(page.locator(".toast:visible")).toContainText("Saved to Favorites");
  release();
  await page.waitForTimeout(700);
  await save.click();
  await expect(page.locator(".toast:visible")).toContainText("Removed from Favorites");
  await expect(page.locator(".toast:visible")).toHaveCount(0, { timeout: 6000 });
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("xpn.concertAlerts.v1") || "{}").seen || [],
    ),
  ).toHaveLength(0);
  // It wasn't marked as announced: saving the artist again can produce the
  // real alert and the View action still leads to a populated result.
  await save.click();
  await expect(page.locator(".toast:visible")).toContainText("Waxahatchee");
  await page.locator(".toast:visible").getByRole("button", { name: "View" }).click();
  await expect(page.locator(".concert-row")).toHaveCount(1);
});

test("calendar dates expose concert availability and use one Tab stop", async ({
  page,
  isMobile,
}) => {
  await routeListings(page);
  await page.goto("/#/concerts");
  if (isMobile) await page.getByRole("button", { name: /^Filters/ }).click();
  const grid = page.locator(".range-grid:visible");
  await expect(grid.locator(".range-day[data-has]").first()).toHaveAccessibleDescription(
    "Concerts listed",
  );
  const active = grid.locator(".range-day[tabindex='0']");
  await expect(active).toHaveCount(1);
  await active.focus();
  const date = await active.getAttribute("data-day");
  await page.keyboard.press("ArrowRight");
  await expect(active).toBeFocused();
  expect(await active.getAttribute("data-day")).not.toBe(date);
  await page.keyboard.press("Tab");
  expect(await grid.evaluate((el) => el.contains(document.activeElement))).toBe(false);
});

test("short-phone long metadata does not put a second player over Listen", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  const now = Date.parse("2026-12-31T08:00:00-05:00");
  await page.clock.setFixedTime(now);
  await page.route(/playlist\/json\/\d{4}-\d\d-\d\d\.json/, (route) =>
    json(route, [
      {
        song: "A Thousand Little Things We Never Got Around to Saying",
        artist: "A Very Long Artist Credit for the Small Screen",
        timeslice: eastern(now - 60000),
      },
    ]),
  );
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/#/listen");
  await page.evaluate(() => (document.documentElement.style.fontSize = "22px"));
  await settle(page);
  await expect(page.locator("html")).toHaveAttribute("data-hero-visible", "");
  const key = page.locator(".hero-play");
  await expect
    .poll(() =>
      key.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    )
    .toBe(true);
});

test("an enlarged station announcement keeps its text, action and dismiss button in the viewport", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.route(/\/updates\.json/, (route) =>
    json(route, {
      updates: [
        {
          id: "long-notice",
          kind: "banner",
          text: "Here's a new concert calendar for our listeners in Philadelphia and beyond.",
          action: { label: "See the concert calendar", url: "https://xpn.org/concerts/" },
        },
      ],
      config: {},
    }),
  );
  for (const [width, height, font] of [
    [320, 568, 22],
    [390, 844, 32],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/#/settings");
    await page.evaluate((px) => (document.documentElement.style.fontSize = `${px}px`), font);
    const banner = page.locator(".station-banner");
    await expect(banner).toBeVisible();
    await settle(page);
    for (const target of [
      banner.locator(".station-banner-text"),
      banner.locator(".station-banner-action"),
      banner.locator(".station-banner-close"),
    ]) {
      const r = await target.boundingBox();
      expect(r.width).toBeGreaterThan(15);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width).toBeLessThanOrEqual(width + 1);
    }
    await expect(banner.locator(".station-banner-close")).toBeEnabled();
  }
});

test("welcome buttons can wrap at the largest text size", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    localStorage.removeItem("xpn.onboarded");
    document.documentElement.style.fontSize = "32px";
  });
  await page.goto("/#/listen");
  await page.locator(".welcome-show").first().click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  const reminder = page.getByRole("button", { name: "Turn on reminders" });
  await expect(reminder).toBeVisible();
  await reminder.scrollIntoViewIfNeeded();
  const r = await reminder.boundingBox();
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.x + r.width).toBeLessThanOrEqual(320);
});

test("skip to content avoids the phone clock and header controls", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/settings");
  await page.addStyleTag({ content: ":root {--safe-area-inset-top:59px;}" });
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
  const skip = page.getByRole("link", { name: "Skip to content" });
  await skip.focus();
  const r = await skip.boundingBox();
  expect(r.y).toBeGreaterThanOrEqual(59);
  await page.keyboard.press("Enter");
  await expect(page.locator(".page-content")).toBeFocused();
  await page.keyboard.press("Tab");
  expect(
    await page.locator(".page-content").evaluate((el) => el.contains(document.activeElement)),
  ).toBe(true);
});

test("Homegrown alarm art fits the tile", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "xpn.alarm.v1",
      JSON.stringify({ enabled: true, streamId: "homegrown", repeatDays: [1, 2, 3, 4, 5] }),
    ),
  );
  await page.goto("/#/settings");
  const mark = page.locator(".alarm-show-mark"),
    text = mark.locator(".wordmark");
  await expect(text).toBeVisible();
  const r = await mark.boundingBox(),
    t = await text.boundingBox();
  expect(t.x).toBeGreaterThanOrEqual(r.x - 1);
  expect(t.x + t.width).toBeLessThanOrEqual(r.x + r.width + 1);
});

test("player, Connect and timer controls clear a tall bottom inset", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/#/shows");
  await page.addStyleTag({
    content: ":root {--safe-area-inset-top:24px;--safe-area-inset-bottom:48px;}",
  });
  await page.locator(".player-track").click();
  const full = page.getByRole("dialog", { name: "Player" });
  const share = full.getByRole("button", { name: "Share" });
  await expect(share).toBeVisible();
  await settle(page, full);
  await share.scrollIntoViewIfNeeded();
  const r = await share.boundingBox();
  expect(r.y + r.height).toBeLessThanOrEqual(752 + 1);
  await full.locator(".full-output").click();
  const connect = page.getByRole("dialog", { name: "Connect" });
  await expect(connect).toBeVisible();
  const last = connect.locator(".output-body button").last();
  if (await last.count()) {
    await last.scrollIntoViewIfNeeded();
    const box = await last.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(752 + 1);
  }
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.goto("/#/listen");
  await page.locator(".hero-play").click();
  await page.getByRole("button", { name: "Sleep timer" }).click();
  await page.getByRole("button", { name: "15 minutes" }).click();
  await page.getByRole("button", { name: /sleep timer. Change/ }).click();
  const cancel = page.getByRole("button", { name: "Cancel timer" });
  await expect(cancel).toBeVisible();
  await settle(page);
  const cr = await cancel.boundingBox();
  expect(cr.y + cr.height).toBeLessThanOrEqual(752 + 1);
});

test("keyboard focus reveals a partially shown story without changing the touch shelf", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await routeListings(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/stories");
  const shelf = page
    .locator(".shelf-row:visible")
    .filter({ has: page.locator(".story-card") })
    .first();
  const first = shelf.locator(".story-card").first(),
    second = shelf.locator(".story-card").nth(1);
  await expect(second).toBeVisible();
  await first.focus();
  await page.keyboard.press("Tab");
  await expect(second).toBeFocused();
  await expect
    .poll(() =>
      second.evaluate((el) => {
        const r = el.getBoundingClientRect(),
          s = el.closest(".shelf-row").getBoundingClientRect();
        return r.left >= s.left - 1 && r.right <= s.right + 1;
      }),
    )
    .toBe(true);
});

test("Tab leaves the sleep timer menu instead of focusing under the shade", async ({ page }) => {
  await page.goto("/#/listen");
  await page.locator(".hero-play").click();
  await page.getByRole("button", { name: "Sleep timer" }).click();
  const menu = page.locator("#sleep-menu:popover-open");
  await expect(menu).toBeVisible();
  await menu.getByRole("button").last().focus();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);
});

test("a framed phone switches to its mini player as the hero scrolls behind the clock", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile);
  await page.goto("/#/settings");
  await page.evaluate(() => {
    const iframe = document.createElement("iframe");
    iframe.id = "test-phone";
    iframe.src = "/?frame=1#/listen";
    iframe.style.cssText =
      "position:fixed;top:0;left:0;width:390px;height:844px;z-index:9999;border:0";
    document.body.append(iframe);
  });
  const frame = page.frameLocator("#test-phone");
  const play = frame.locator(".hero-play");
  await expect(play).toBeVisible();
  await expect(frame.locator(".now-info h2")).toHaveText(SONGS[0][0]);
  await play.evaluate((el) =>
    el.ownerDocument.documentElement.style.setProperty("--safe-area-inset-top", "59px"),
  );
  await expect(frame.locator("html")).toHaveAttribute("data-hero-visible", "");
  await expect
    .poll(() => play.evaluate((el) => el.ownerDocument.querySelector(".status-scrim").offsetHeight))
    .toBeGreaterThan(59);
  await play.evaluate((el) => {
    el.ownerDocument.querySelector(".page-content").style.paddingBottom = "120vh";
    el.ownerDocument.defaultView.scrollBy(0, el.getBoundingClientRect().top - 4);
  });
  await expect.poll(() => play.evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(30);
  await expect(frame.locator("html")).not.toHaveAttribute("data-hero-visible", "");
  await expect(frame.locator(".player-bar")).toBeVisible();
});

test("first-save feedback leaves episode Play and enlarged concert calendar actions reachable", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await routeListings(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/#/shows/show/sleepyhollow/episode/sh-4");
  const sheet = page.locator(".detail-dialog:visible").last();
  const play = sheet.getByRole("button", { name: /Play episode/ });
  await expect(play).toBeVisible();
  await sheet.getByRole("button", { name: /^Save/ }).click();
  await expect(sheet.locator(".toast")).toContainText("Saved to Favorites");
  await expect(sheet.locator(".toast")).toBeInViewport({ ratio: 0.9 });
  await play.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      play.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    )
    .toBe(true);
  await page.evaluate(() => localStorage.removeItem("xpn.hint.saved"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/concerts");
  await page.addStyleTag({
    content: ":root{font-size:24px;--safe-area-inset-top:47px;--safe-area-inset-bottom:34px;}",
  });
  await page.locator(".concert-open").first().click();
  const concert = page.locator(".concert-sheet");
  await concert.getByRole("button", { name: /^Save/ }).click();
  await expect(concert.locator(".toast")).toContainText("Saved to Favorites");
  const calendar = concert.getByRole("button", { name: "Add to calendar" });
  await calendar.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      calendar.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    )
    .toBe(true);
});
