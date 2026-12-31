import { test, expect, settle, routeListings, SONGS, EVENTS, VIDEOS } from "./fixtures.mjs";

const longName = "TheVeryLongArtistNameWithNoSpacesAndAReallyLongTitle";
const sizes = [
  [402, 780, 16],
  [320, 568, 16],
  [320, 568, 22],
  [375, 667, 20],
  [844, 390, 18],
];
async function fits(page, selector) {
  const sheet = page.locator(selector);
  await expect(sheet).toBeVisible();
  for (const [width, height, size] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate((px) => (document.documentElement.style.fontSize = px + "px"), size);
    await settle(page);
    const overflow = await sheet.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow, selector + " at " + width + " and " + size + "px type").toBeLessThanOrEqual(1);
  }
}
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});
test("Connect keeps the device, volume and AirPlay within the sheet while playing", async ({
  page,
}) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.webkitShowPlaybackTargetPicker = () => {};
    Object.defineProperty(navigator, "userAgent", { value: "iPhone" });
  });
  const previous = SONGS[0];
  try {
    SONGS[0] = ["Just Another Moment", "Michael Kiwanuka"];
    await page.setViewportSize({ width: 402, height: 780 });
    await page.goto("/");
    await page.locator(".hero-play").click();
    await page.locator('.hero-key[aria-label="Play on another device"]').click();
    await expect(page.locator(".output-now[data-on]")).toContainText("Just Another Moment");
    await expect(page.locator(".output-artist")).toHaveText("Michael Kiwanuka");
    await expect(page.locator(".output-system")).toContainText("AirPlay");
    await fits(page, ".output-sheet");
    const edges = await page.locator(".output-body > *").evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect(),
          p = e.parentElement.getBoundingClientRect();
        return Math.round(r.left - p.left - (p.right - r.right));
      }),
    );
    expect(edges).toEqual([0, 0, 0]);
  } finally {
    SONGS[0] = previous;
  }
});
test("A venue and a video title with no spaces stay inside their sheets", async ({ page }) => {
  const old = EVENTS[0].venue.venue,
    video = VIDEOS[0].name;
  try {
    EVENTS[0].venue.venue = longName;
    VIDEOS[0].name = longName + " - World Cafe | Studio Session";
    await routeListings(page);
    await page.goto("/#/concerts");
    await page.locator(".concert-open").first().click();
    await expect(page.locator(".concert-sheet")).toContainText(longName);
    await fits(page, ".concert-sheet");
    await page.goto("/?video#/videos/video/" + VIDEOS[0].id);
    await expect(page.locator(".watch-title")).toContainText(longName);
    await fits(page, ".watch-page");
  } finally {
    EVENTS[0].venue.venue = old;
    VIDEOS[0].name = video;
  }
});
test("Holding a checked switch with reduced motion preserves its position", async ({ page }) => {
  await page.goto("/#/settings");
  const alarm = page.getByRole("switch", { name: "Radio alarm" });
  await alarm.click();
  await expect(alarm).toHaveAttribute("aria-checked", "true");
  const thumb = alarm.locator("span");
  const before = await thumb.boundingBox();
  await page.mouse.move(before.x + 8, before.y + 8);
  await page.mouse.down();
  try {
    expect(await alarm.evaluate((el) => el.matches(":active"))).toBe(true);
    expect((await thumb.boundingBox()).x).toBeCloseTo(before.x, 1);
  } finally {
    await page.mouse.up();
  }
});
