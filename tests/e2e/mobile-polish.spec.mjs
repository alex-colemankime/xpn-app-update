import { artField } from "../../art-tint.js";
import { test, expect, eastern, json } from "./fixtures.mjs";

test.skip(({ isMobile }) => !isMobile, "mobile navigation");

const longArtist =
  "The Extremely Long Artist Name Featuring Several Other Incredible Artists and a Full Orchestra";
const cover = "https://art.example/cover.svg";
async function radioFixture(page, artist = longArtist) {
  const song = { song: "An example track", artist, album: "", image: cover };
  await page.route(/playlist\/json\/\d{4}/, (route) =>
    json(route, [{ ...song, timeslice: eastern(Date.now() - 30000) }]),
  );
  await page.route(/nowplaying\/.*\.json/, (route) =>
    json(route, [{ ...song, duration: "03:30" }]),
  );
  await page.route(cover, (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      headers: { "access-control-allow-origin": "*" },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#c82828"/></svg>',
    }),
  );
}

for (const theme of ["light", "dark"]) {
  test(`artwork wash stays behind every tab even with the player hidden or paused, ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await radioFixture(page, "Example Artist");
    await page.goto("/#/listen");
    await page.setViewportSize({ width: 390, height: 844 });
    const expected = artField([200, 40, 40])[theme];
    const rgb = `rgb(${[1, 3, 5].map((i) => parseInt(expected.slice(i, i + 2), 16)).join(", ")})`;
    const glow = page.locator(".player-glow").first();
    const palette = () =>
      glow.evaluate((el) => {
        const pane = getComputedStyle(el, "::before");
        return [getComputedStyle(el).opacity, pane.opacity, pane.backgroundColor];
      });
    await expect.poll(palette).toEqual(["1", "1", rgb]);
    await expect(page.locator(".player-bar")).toBeHidden();
    for (const tab of ["Shows", "Discover", "Concerts", "Favorites", "Listen"]) {
      await page.locator(".mobile-nav").getByRole("button", { name: tab, exact: true }).click();
      await expect.poll(palette).toEqual(["1", "1", rgb]);
    }
    await page.evaluate(() => scrollBy(0, 200));
    await expect.poll(palette).toEqual(["1", "1", rgb]);
  });
}

test("long live artist names move only when clipped and are still readable with reduced motion", async ({
  page,
}) => {
  await radioFixture(page);
  await page.goto("/#/listen");
  const line = page.locator(".now-artist");
  await expect(line).toHaveText(longArtist);
  await expect(line).toHaveAttribute("data-overflow", "");
  const moving = line.locator(".overflow-line-text");
  await expect(moving).toHaveCSS("animation-name", "read-long-line");
  const travel = await moving.evaluate((el) => {
    const a = el.getAnimations()[0];
    a.currentTime = a.effect.getTiming().duration * 0.9;
    return new DOMMatrix(getComputedStyle(el).transform).m41;
  });
  expect(travel).toBeLessThan(-10);
  await page.locator(".hero-play").click();
  await page.locator(".mobile-nav").getByRole("button", { name: "Shows" }).click();
  const mini = page.locator(".player-track small .overflow-line");
  await expect(mini).toHaveText(longArtist);
  await expect(mini).toHaveAttribute("data-overflow", "");
  await page.locator(".player-track").click();
  const full = page.locator(".full-song .overflow-line");
  await expect(full).toHaveText(longArtist);
  await expect(full).toHaveAttribute("data-overflow", "");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(full.locator(".overflow-line-text")).toHaveCSS("animation-name", "none");
  await expect(full.locator(".overflow-line-text")).toHaveCSS("white-space", "normal");
});

test("a short artist name does not move and empty Favorites fills the viewport", async ({
  page,
}) => {
  await radioFixture(page, "Example Artist");
  await page.goto("/#/listen");
  await expect(page.locator(".now-artist")).toHaveText("Example Artist");
  await expect(page.locator(".now-artist")).not.toHaveAttribute("data-overflow");
  await expect(page.locator(".now-artist .overflow-line-text")).toHaveCSS("animation-name", "none");
  await page.locator(".mobile-nav").getByRole("button", { name: "Favorites" }).click();
  await expect(page.getByText("No saved songs yet")).toBeVisible();
  const fills = () =>
    page
      .locator(".main-shell")
      .evaluate((el) => el.getBoundingClientRect().height >= innerHeight - 1);
  await expect.poll(fills).toBe(true);
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(fills).toBe(true);
});

test("Listen header remains above the artwork wash after the route fade", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await radioFixture(page, "Example Artist");
  await page.goto("/#/shows");
  await page.locator(".mobile-nav").getByRole("button", { name: "Listen" }).click();
  await expect(page.locator(".now-stage")).toBeVisible();
  await page.waitForTimeout(300);
  const header = page.locator(".topbar");
  const unobscured = () =>
    header.evaluate((el) =>
      [...el.querySelectorAll("button, a")].map((button) => {
        const box = button.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return button.contains(hit);
      }),
    );
  await expect.poll(unobscured).toEqual([true, true, true]);
  await header.getByRole("button", { name: "Settings" }).click();
  await expect(page.locator(".main-shell")).toHaveAttribute("data-screen", "settings");
});
