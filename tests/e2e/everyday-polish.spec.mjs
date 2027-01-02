import { test, expect, routeListings, eastern, json, SONGS } from "./fixtures.mjs";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await routeListings(page);
});

test("a selected Saved filter can still be removed after the last concert is unsaved", async ({
  page,
  isMobile,
}) => {
  await page.goto("/#/concerts");
  const heart = page.locator(".concert-row button[aria-label^='Save']").first();
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  const button = page.getByRole("button", { name: /^Filters/ });
  const filters = page.locator(isMobile ? ".filter-sheet" : ".concert-filters");
  if (isMobile) await button.click();
  const saved = filters.getByRole("button", { name: "Saved", exact: true });
  await saved.click();
  await expect(saved).toHaveAttribute("aria-pressed", "true");
  if (isMobile) await filters.getByRole("button", { name: "Show 1 concert", exact: true }).click();
  await expect(page.locator(".concert-row")).toHaveCount(1);
  await heart.click();
  await expect(page.locator(".concert-row")).toHaveCount(0);
  if (isMobile) await button.click();
  await expect(saved).toHaveAttribute("aria-pressed", "true");
  await saved.click();
  if (isMobile) await filters.getByRole("button", { name: "Show 3 concerts", exact: true }).click();
  await expect(page.locator(".concert-row")).toHaveCount(3);
});

test("an empty Favorites category does not show an unrelated search", async ({ page }) => {
  await page.goto("/#/concerts");
  await page.locator(".concert-row button[aria-label^='Save']").first().click();
  await page.goto("/#/favorites");
  await page.getByRole("button", { name: "Videos", exact: true }).click();
  await expect(page.getByText("No saved videos yet")).toBeVisible();
  await expect(page.getByPlaceholder("Search saved videos")).toHaveCount(0);
  await page.locator(".toolbar").getByRole("button", { name: "Concerts", exact: true }).click();
  await expect(page.getByPlaceholder("Search saved concerts")).toBeVisible();
});

test("a pending song archive lookup reserves its menu row", async ({ page }) => {
  let release;
  await page.route(/xpn\.org\/program\/world-cafe\//, async (route) => {
    await new Promise((resolve) => (release = resolve));
    await route.fulfill({ status: 404, body: "" });
  });
  await page.goto("/");
  const recent = page.getByRole("region", { name: "Recently played" });
  await recent.locator(".track-open", { hasText: SONGS[1][0] }).click();
  const menu = page.getByRole("dialog", { name: new RegExp("^" + SONGS[1][0] + " by") });
  const pending = menu.getByRole("button", { name: "Checking archive…" });
  await expect(pending).toBeDisabled();
  const before = await menu.getByRole("button", { name: "Share song" }).boundingBox();
  await expect.poll(() => Boolean(release)).toBe(true);
  release();
  await expect(menu.getByRole("button", { name: "Archive unavailable" })).toBeDisabled();
  const after = await menu.getByRole("button", { name: "Share song" }).boundingBox();
  expect(after.y).toBeCloseTo(before.y, 0);
});

test("collapsing Recently played keeps its control in view", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone scroll behavior");
  const now = Date.now();
  await page.route(/playlist\/json\/\d{4}-\d\d-\d\d\.json/, (route) =>
    json(
      route,
      Array.from({ length: 25 }, (_, i) => ({
        song: "Fixture song " + i,
        artist: "Fixture artist",
        timeslice: eastern(now - (i + 1) * 60000),
      })),
    ),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Show more songs" }).click();
  const collapse = page.getByRole("button", { name: "Show fewer songs" });
  await collapse.click();
  await expect(page.getByRole("button", { name: "Show more songs" })).toBeInViewport();
});
