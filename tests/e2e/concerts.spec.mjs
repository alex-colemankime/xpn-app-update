// The Concerts screen in use: the calendar's days and sheets, its views and
// filters, alerts for artists the listener likes, and a concert's own link.
import { test, expect, json, routeListings, settle, EVENTS } from "./fixtures.mjs";

test.beforeEach(({ page }) => routeListings(page));

test("concerts are grouped by day, and a concert's sheet has its tickets", async ({ page }) => {
  await page.goto("/#/concerts");
  const first = page.locator(".concert-day").first();
  await expect(first.getByRole("heading")).toBeVisible();
  await first.locator(".concert-open").first().click();
  const sheet = page.locator(".concert-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Tickets" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Add to calendar" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  // A view narrows the list, and All shows every concert again.
  const count = page.locator("#concert-results");
  const all = await count.textContent();
  await page.getByRole("button", { name: "WXPN Welcomes", exact: true }).click();
  await expect(page.getByRole("button", { name: "WXPN Welcomes", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(count).toHaveText(all);
  // A search that leaves none is announced too, and Clear lets a search go.
  const search = page.getByPlaceholder("Search concerts");
  await search.fill("no such band zzz");
  await expect(page.getByText("No concerts match")).toBeVisible();
  await expect(count).toHaveText(/^0 of \d+ concerts$/);
  await search.fill("Big Thief");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(search).toHaveValue("");
  await expect(count).toHaveText(all);
});

test("the calendar is read once it is needed, and its soonest concerts show first", async ({
  page,
}) => {
  let reads = 0;
  let rest; // sends the calendar's second page, held back until then
  await page.route(/wp-json\/tribe\/events/, async (route) => {
    reads++;
    const second = new URL(route.request().url()).searchParams.get("page") === "2";
    if (second) await new Promise((send) => (rest = send));
    await json(route, {
      events: second ? EVENTS.slice(1) : EVENTS.slice(0, 1),
      total: EVENTS.length,
      total_pages: 2,
    });
  });
  await page.goto("/");
  await expect(page.locator(".recent-panel .track-open").first()).toBeVisible();
  await settle(page);
  expect(reads, "nothing on Listen needs the calendar").toBe(0);
  await page.evaluate(() => (location.hash = "#/concerts"));
  const rows = page.locator(".concert-row");
  await expect(rows).toHaveCount(1);
  // How many there are isn't known yet, so no number is given.
  const count = page.locator("#concert-results");
  await expect(count).toBeEmpty();
  // A search only the rest can answer waits for it, rather than finding none.
  await page.getByPlaceholder("Search concerts").fill("Big Thief");
  await expect(page.getByText("Loading concerts…")).toBeAttached();
  await expect(page.getByText("No concerts match")).toHaveCount(0);
  rest();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Big Thief");
  await expect(count).toHaveText(`1 of ${EVENTS.length} concerts`);
});

test("on a small phone, how many concerts Filters leaves is always in view", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/#/concerts");
  await page.getByRole("button", { name: /^Filters/ }).click();
  const sheet = page.locator(".filter-sheet");
  await settle(page, sheet);
  const show = sheet.getByRole("button", { name: /^Show \d+ concerts?$/ });
  await expect(show).toBeInViewport({ ratio: 1 });
  // A choice reached with the keyboard stops above the bar it is pinned in.
  const last = sheet.locator(".choices button").last();
  await last.focus();
  const box = await last.boundingBox();
  const bar = await sheet.locator(".sheet-actions").boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
  await expect(show).toBeInViewport({ ratio: 1 });
  await show.click();
  await expect(sheet).toBeHidden();
});

test("a day picked in Filters narrows the list, and Weekend lets it go", async ({ page }) => {
  await page.goto("/#/concerts");
  await expect(page.locator(".concert-row")).toHaveCount(EVENTS.length);
  await page.getByRole("button", { name: /^Filters/ }).click();
  const sheet = page.locator(".filter-sheet");
  await expect(sheet.locator(".range-day"), "six whole weeks").toHaveCount(42);
  // The last concert's day, on the page the calendar opens at or the one before.
  const { year, month, day } = EVENTS.at(-1).start_date_details;
  const name = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const pick = sheet.getByRole("button", {
    name: name.format(Date.UTC(year, month - 1, day)),
    exact: true,
  });
  if (!(await pick.count())) await sheet.getByRole("button", { name: "Previous month" }).click();
  await pick.click();
  await expect(pick).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Show 1 concert" }).click();
  await expect(page.locator(".concert-row")).toHaveCount(1);
  await expect(page.locator(".concert-row")).toContainText("Big Thief");
  const filters = page.getByRole("button", { name: /^Filters/ });
  await expect(filters).toHaveText("Filters1 in use");
  await page.getByRole("button", { name: "Weekend", exact: true }).click();
  await expect(filters).toHaveText("Filters");
});

test("a concert by an artist of a saved song is announced, and View shows only artists you like", async ({
  page,
  context,
}) => {
  // A saved song by Waxahatchee, who is on the calendar (fixtures.mjs, EVENTS).
  await context.addInitScript(() => {
    const id = "waxahatchee--right-back-to-it";
    localStorage.setItem(
      "xpn.favorites.v1",
      JSON.stringify({
        songs: { [id]: { id, title: "Right Back to It", artist: "Waxahatchee", savedAt: 1 } },
      }),
    );
  });
  await page.goto("/");
  const notice = page.getByText("Waxahatchee at Union Transfer");
  await expect(notice).toBeVisible();
  await page.getByRole("button", { name: "View" }).click();
  await expect(page).toHaveURL(/#\/concerts/);
  await expect(page.locator(".concert-row")).toHaveCount(1);
  await expect(page.locator(".concert-row")).toContainText("Waxahatchee");
  await expect(page.getByRole("button", { name: /^Filters 1 in use/ })).toBeVisible();
  // Announced once: coming back doesn't announce it again, even once the
  // calendar is on screen. It is there from the list kept on the device,
  // without reading xpn.org's calendar a second time.
  let reads = 0;
  page.on("request", (request) => {
    if (/wp-json\/tribe\/events/.test(request.url())) reads++;
  });
  await page.reload();
  await expect(page.locator(".concert-row").first()).toBeVisible();
  await settle(page);
  await expect(page.getByText("Waxahatchee at Union Transfer")).toHaveCount(0);
  expect(reads, "a calendar read moments ago is not read again").toBe(0);
});

test("a kept calendar that has gone stale is read again, and says so if that fails", async ({
  page,
}) => {
  await page.goto("/#/concerts");
  await expect(page.locator(".concert-row").first()).toBeVisible();
  const rows = await page.locator(".concert-row").count();
  // A day and an hour on, with the calendar unreachable.
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem("xpn.concerts.cache"));
    localStorage.setItem(
      "xpn.concerts.cache",
      JSON.stringify({ ...kept, at: kept.at - 25 * 3600000 }),
    );
  });
  await page.route(/wp-json\/tribe\/events/, (route) => route.abort());
  const failed = page.waitForEvent("requestfailed", (r) => /tribe\/events/.test(r.url()));
  await page.reload();
  await failed;
  // The list stays, and says it may be out of date.
  const note = page.getByText("this list may be out of date");
  await expect(note).toBeVisible();
  await expect(page.locator(".concert-row")).toHaveCount(rows);
  // The calendar comes back: Try again reads it, and the note goes.
  await page.unroute(/wp-json\/tribe\/events/);
  await routeListings(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(note).toBeHidden();
  await expect(page.locator(".concert-row")).toHaveCount(rows);
});

test("an alert's View lets go of filters left from before", async ({ page, context }) => {
  await context.addInitScript(() => {
    const id = "waxahatchee--right-back-to-it";
    localStorage.setItem(
      "xpn.favorites.v1",
      JSON.stringify({
        songs: { [id]: { id, title: "Right Back to It", artist: "Waxahatchee", savedAt: 1 } },
      }),
    );
  });
  await page.goto("/#/concerts");
  const view = page.getByRole("button", { name: "View" });
  await expect(view).toBeVisible();
  // A search from before that hides every concert.
  await page.getByPlaceholder("Search concerts").fill("no such band zzz");
  await expect(page.getByText("No concerts match")).toBeVisible();
  await view.click();
  await expect(page.getByPlaceholder("Search concerts")).toHaveValue("");
  await expect(page.locator(".concert-row")).toHaveCount(1);
  await expect(page.locator(".concert-row")).toContainText("Waxahatchee");
});

test("Back closes a concert's sheet and stays on Concerts; its link opens it again", async ({
  page,
}) => {
  await page.goto("/#/listen");
  await page.goto("/#/concerts");
  await page.locator(".concert-day .concert-open").first().click();
  const sheet = page.locator(".concert-sheet");
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/#\/concerts\/concert\//);
  const link = page.url();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/#\/concerts$/);
  await page.goto(link);
  await expect(sheet).toBeVisible();
});

test("a concert's link opens its sheet over any screen, once", async ({ page }) => {
  await page.goto("/#/concerts");
  await page.locator(".concert-day .concert-open").first().click();
  const id = page.url().split("/concert/")[1];
  await page.goto(`/#/listen/concert/${id}`);
  await expect(page.locator(".concert-sheet")).toHaveCount(1);
  await expect(page.locator(".concert-sheet")).toBeVisible();
});

test("turning the phone and back leaves the concerts as wide as the screen", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a phone's");
  const events = Array.from({ length: 40 }, (_, i) => ({ ...EVENTS[0], id: 200 + i }));
  await page.route(/wp-json\/tribe\/events/, (route) =>
    json(route, { events, total: events.length, total_pages: 1 }),
  );
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto("/#/concerts");
  await page.getByRole("button", { name: "Show more concerts" }).click();
  // Seen sideways, then far off the screen, where a row keeps its last height.
  const rows = page.locator(".concert-row");
  await rows.nth(events.length - 1).scrollIntoViewIfNeeded();
  await settle(page);
  await rows.first().scrollIntoViewIfNeeded();
  await settle(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await settle(page);
  expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBe(375);
});
