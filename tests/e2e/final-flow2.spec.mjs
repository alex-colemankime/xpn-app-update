import { test, expect, settle, routeListings } from "./fixtures.mjs";

test("Back from a show restores the host sheet's position and focus", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phone sheet scroll");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/#/shows/host/raina-douris");
  const host = page.getByRole("dialog", { name: "Raina Douris" });
  await expect(host).toBeVisible();
  await settle(page, host);
  const show = host.getByRole("button", { name: /^World Cafe/ });
  const top = await show.evaluate((el) => {
    const sheet = el.closest("dialog");
    sheet.scrollTop = 120;
    el.focus({ preventScroll: true });
    const top = sheet.scrollTop;
    el.click();
    return top;
  });
  expect(top).toBeGreaterThan(20);
  await expect(page.getByRole("dialog", { name: "World Cafe" })).toBeVisible();
  await page.goBack();
  await expect(host).toBeVisible();
  await expect.poll(() => host.evaluate((el) => el.scrollTop)).toBe(top);
  await expect(show).toBeFocused();
});

test("show and archive searches keep independent queries", async ({ page }) => {
  await routeListings(page);
  await page.goto("/#/shows");
  const modes = page.getByLabel("Browse shows");
  await page.getByPlaceholder("Search shows and hosts").fill("Raina Douris");
  await modes.getByRole("button", { name: "Archive" }).click();
  const archive = page.getByPlaceholder("Search episodes");
  await expect(archive).toHaveValue("");
  await archive.fill("Sleepy Hollow");
  await modes.getByRole("button", { name: "Hosts" }).click();
  await expect(page.getByPlaceholder("Search shows and hosts")).toHaveValue("Raina Douris");
  await modes.getByRole("button", { name: "Archive" }).click();
  await expect(archive).toHaveValue("Sleepy Hollow");
});

test("a schedule day deliberately selected stays chosen across midnight", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T23:59:50-05:00") });
  await page.goto("/#/shows");
  const days = page.getByLabel("Schedule day");
  const friday = days.getByRole("button", { name: "Friday", exact: true });
  await friday.click();
  await expect(friday).toHaveAttribute("aria-pressed", "true");
  await page.clock.fastForward(30000);
  await expect(days.getByRole("button", { name: "Tuesday, today" })).toBeVisible();
  await expect(friday).toHaveAttribute("aria-pressed", "true");
});

test("Up next replaces the video within the same watch sheet and focuses its title", async ({
  page,
}) => {
  await routeListings(page);
  await page.goto("/#/videos");
  await page.locator(".video-hero:visible").click();
  const watch = page.locator(".watch-page");
  await expect(watch).toBeVisible();
  await watch.evaluate((el) => {
    el.dataset.sheetIdentity = "same";
  });
  const newVideo = watch.locator(".watch-next .video-card:visible").first();
  await newVideo.click();
  await expect(watch).toHaveAttribute("data-sheet-identity", "same");
  await expect(watch.locator(".watch-title")).toContainText("Artist 1");
  await expect(watch.locator(".watch-title")).toBeFocused();
  await expect(watch.getByRole("button", { name: "Follow World Cafe" })).toBeVisible();
  await page.goBack();
  await expect(watch).toHaveCount(0);
  await expect(page).toHaveURL(/#\/videos$/);
});
