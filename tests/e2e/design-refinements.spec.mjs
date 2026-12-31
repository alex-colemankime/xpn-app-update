import { test, expect, settle, routeListings, SONGS } from "./fixtures.mjs";

test("long tab labels form deliberate rows at large text sizes", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await routeListings(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [screen, expectedRows] of [
    ["shows", 2],
    ["concerts", 2],
    ["favorites", 2],
  ]) {
    await page.goto("/#/" + screen);
    await page.evaluate(() => (document.documentElement.style.fontSize = "22px"));
    const tabs = page.locator(".toolbar:visible .segmented button:visible");
    await expect(tabs.first()).toBeVisible();
    await settle(page);
    const layout = await tabs.evaluateAll((items) => ({
      rows: getComputedStyle(items[0].parentElement).gridTemplateRows.split(" ").length,
      boxes: items.map((item) => ({
        name: item.textContent,
        x: item.offsetLeft,
        w: item.offsetWidth,
        h: item.offsetHeight,
      })),
      fits: items.every((item) => {
        const r = item.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.height >= 44 && r.width >= 44;
      }),
    }));
    // Grid rows align their top edges; uneven text may use two internal lines.
    expect(layout.rows, screen).toBe(expectedRows);
    expect(layout.fits, screen + " " + JSON.stringify(layout.boxes)).toBe(true);
    if (screen === "favorites") {
      const concerts = tabs.filter({ hasText: /^Concerts$/ });
      const fits = await concerts.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length === 1;
      });
      expect(fits).toBe(true);
    }
  }
});

test("when album art is unavailable, Listen uses a distinct square station sleeve", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/listen");
  await expect(page.locator(".now-info h2")).toHaveText(SONGS[0][0]);
  const sleeve = page.locator(".now-art:has(.station-art)");
  await expect(sleeve).toBeVisible();
  await settle(page, sleeve);
  await expect
    .poll(async () => {
      const r = await sleeve.boundingBox();
      return Boolean(r && r.width > 200 && Math.abs(r.width - r.height) < 1);
    })
    .toBe(true);
  const colors = await sleeve.evaluate((el) => [
    getComputedStyle(el.querySelector(".station-art")).backgroundColor,
    getComputedStyle(el.closest(".now-stage")).backgroundColor,
  ]);
  expect(colors[0]).not.toBe(colors[1]);
  await expect(page.locator(".hero-play")).toBeVisible();
});

test("the on-air host portrait keeps its aspect ratio with larger text", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile);
  await page.clock.setFixedTime(new Date("2026-10-23T18:30:00-04:00"));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/#/shows");
  await page.getByRole("button", { name: "Hosts", exact: true }).click();
  await page.evaluate(() => (document.documentElement.style.fontSize = "22px"));
  const photo = page.locator(".host-lead-photos img").first();
  await expect(photo).toBeVisible();
  await settle(page);
  const r = await photo.boundingBox();
  expect(r.width / r.height).toBeCloseTo(0.8, 1);
});
