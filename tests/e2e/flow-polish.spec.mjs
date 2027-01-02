import { test, expect, settle, routeListings } from "./fixtures.mjs";

test("rapid concert taps still need only one Back", async ({ page }) => {
  await routeListings(page);
  await page.goto("/#/concerts");
  const row = page.locator(".concert-open").first();
  await row.waitFor();
  await row.evaluate((el) => {
    el.click();
    el.click();
  });
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(() => history.state.depth)).toBe(1);
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/concerts$/);
});

test("Back restores the show sheet's place and host focus", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone sheet scroll");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/#/shows/show/worldcafe");
  const show = page.getByRole("dialog", { name: "World Cafe" });
  await expect(show).toBeVisible();
  await settle(page, show);
  const hostButton = show.getByRole("button", { name: "Raina Douris" });
  const top = await hostButton.evaluate((el) => {
    const sheet = el.closest("dialog");
    sheet.scrollTop = 120;
    el.focus({ preventScroll: true });
    const top = sheet.scrollTop;
    el.click();
    return top;
  });
  expect(top).toBeGreaterThan(20);
  await expect(page.getByRole("dialog", { name: "Raina Douris" })).toBeVisible();
  await page.goBack();
  await expect(show).toBeVisible();
  await expect.poll(() => show.evaluate((el) => el.scrollTop)).toBe(top);
  await expect(hostButton).toBeFocused();
});

test("direct story close restores page focus and releases tabs", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone story sheet");
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await routeListings(page);
  await page.goto("/#/stories/story/900");
  await page.getByRole("button", { name: "Close story" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#main-content")).toBeFocused();
  await page.locator(".mobile-nav").getByRole("button", { name: "Shows" }).click();
  await expect(page).toHaveURL(/#\/shows$/);
});

test("cold Discover loading gives feedback and keeps navigation fixed", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phone navigation");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    document.documentElement.style.fontSize = "22px";
  });
  await routeListings(page);
  await page.route(/StoriesScreen-.*\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto("/#/listen", { waitUntil: "domcontentloaded" });
  const nav = page.locator(".mobile-nav");
  await nav.getByRole("button", { name: "Discover" }).click();
  await expect(page.locator(".screen-loading:visible")).toBeVisible();
  await expect(nav).toBeVisible();
  await expect(page.locator(".topbar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Discover" })).toBeVisible();
});

test("tab motion is content-only and respects reduced motion", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await routeListings(page);
  await page.goto("/#/shows");
  const nav = page.locator(isMobile ? ".mobile-nav" : ".app-sidebar");
  const concerts = nav.getByRole("button", { name: "Concerts" });
  const header = page.locator(isMobile ? ".topbar" : ".app-sidebar");
  const player = page.locator(".player-bar:visible");
  await expect(concerts).toBeVisible();
  await expect(player).toBeVisible();
  const before = await header.boundingBox();
  const playerBefore = await player.boundingBox();
  await concerts.click();
  const content = page.locator(".page-content > section:visible");
  await expect(content).toHaveCSS("animation-name", "screen-enter");
  await expect(content).toHaveCSS("animation-duration", "0.14s");
  await expect(header).toHaveCSS("animation-name", "none");
  await expect(player).toHaveCSS("animation-name", "none");
  expect(await header.boundingBox()).toEqual(before);
  expect(await player.boundingBox()).toEqual(playerBefore);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await nav.getByRole("button", { name: "Shows" }).click();
  await expect(content).toHaveCSS("animation-name", "none");
});
