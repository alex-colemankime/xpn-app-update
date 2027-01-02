import { test, expect, routeListings } from "./fixtures.mjs";

test("the full player does not offer an unavailable playlist", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone full player");
  await page.goto("/#/listen");
  await page.getByRole("button", { name: "Homegrown", exact: true }).first().click();
  await page.locator(".mobile-nav").getByRole("button", { name: "Shows", exact: true }).click();
  await page.locator(".player-track").click();
  const full = page.getByRole("dialog", { name: "Player" });
  await expect(full).toBeVisible();
  await expect(full.getByRole("button", { name: "Recently played, on Listen live" })).toHaveCount(
    0,
  );
});
test("paused live radio identifies station, not an on-demand song", async ({ page }) => {
  await page.goto("/#/shows");
  const bar = page.getByRole("contentinfo", { name: "Radio player" });
  await expect(bar.locator(".player-track small")).toContainText("WXPN · Listen live");
});
test("failed archive playback leaves a persistent retry cue", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone full player");
  await routeListings(page);
  await page.route(/media\.xpn\.org\/archive\//, (route) => route.abort());
  await page.goto("/#/shows");
  await page.getByLabel("Browse shows").getByRole("button", { name: "Archive" }).click();
  await page
    .getByRole("button", { name: /^Play Sleepy Hollow,/ })
    .first()
    .click();
  const bar = page.getByRole("contentinfo", { name: "Archive player" });
  await expect(bar.locator(".player-track small")).toContainText("Couldn’t play. Try again.");
  await bar.locator(".player-track").click();
  const full = page.getByRole("dialog", { name: "Player" });
  await expect(full.locator(".full-status")).toHaveText("Couldn’t play. Try again.");
  await expect(full.getByRole("button", { name: /Try again/ })).toBeVisible();
});
