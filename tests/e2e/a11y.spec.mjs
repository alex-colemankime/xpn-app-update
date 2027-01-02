// Accessibility: every screen, and the sheets and panels that open over
// them, checked with axe (WCAG 2.1 A and AA) in light and dark, at phone and
// desktop sizes. Only what's on screen is checked: screens in the
// background are hidden, as a screen reader finds them.
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import { test, expect, routeListings, settle, STORIES } from "./fixtures.mjs";

// Listings to check, not just empty states (fixtures.mjs).
test.beforeEach(({ page }) => routeListings(page));

const VIEWS = {
  listen: async (page) => {
    await page.goto("/#/listen");
    await expect(page.locator(".now-info h2")).toBeVisible();
  },
  favorites: async (page) => {
    await page.goto("/#/favorites");
    await expect(page.getByRole("region", { name: "Favorites" })).toBeVisible();
  },
  "shows, schedule": async (page) => {
    await page.goto("/#/shows");
    await expect(page.locator(".schedule-row").first()).toBeVisible();
  },
  "shows, all": async (page) => {
    await page.goto("/#/shows");
    await page.getByLabel("Browse shows").getByRole("button", { name: "All shows" }).click();
    await expect(page.locator(".show-card").first()).toBeVisible();
  },
  "a show's sheet": async (page) => {
    await page.goto("/#/shows/show/worldcafe");
    await expect(page.getByRole("dialog", { name: "World Cafe" })).toBeVisible();
  },
  "shows, hosts": async (page) => {
    await page.goto("/#/shows");
    await page.getByLabel("Browse shows").getByRole("button", { name: "Hosts" }).click();
    await expect(page.locator(".host-card").first()).toBeVisible();
  },
  "a host's sheet": async (page) => {
    await page.goto("/#/shows/host/dan-reed");
    await expect(page.getByRole("dialog", { name: "Dan Reed" })).toBeVisible();
  },
  "shows, archive": async (page) => {
    await page.goto("/#/shows");
    await page.getByLabel("Browse shows").getByRole("button", { name: "Archive" }).click();
    await expect(page.locator(".archive-row").first()).toBeVisible();
  },
  stories: async (page) => {
    await page.goto("/#/stories");
    await expect(page.locator(".story-card:visible").first()).toBeVisible();
  },
  "a story": async (page) => {
    await page.goto(`/#/stories/story/${STORIES[0].id}`);
    await expect(page.locator(".story-words")).toBeVisible();
  },
  videos: async (page) => {
    await page.goto("/#/videos");
    await expect(page.locator(".video-card").first()).toBeVisible();
  },
  concerts: async (page) => {
    await page.goto("/#/concerts");
    await expect(page.locator(".concert-row").first()).toBeVisible();
  },
  "concerts, filter open": async (page) => {
    await page.goto("/#/concerts");
    await openFilters(page);
  },
  "concerts, a view and Filters on": async (page) => {
    await page.goto("/#/concerts");
    await page.getByRole("button", { name: "WXPN Welcomes", exact: true }).click();
    await openFilters(page);
    await page.getByRole("button", { name: "Philadelphia Area", exact: true }).click();
    const show = page.getByRole("button", { name: /^Show \d+ concert/ });
    if (await show.isVisible()) await show.click();
    await expect(page.locator(".concert-count")).toBeVisible();
  },
  "a concert's sheet": async (page) => {
    await page.goto("/#/concerts");
    await page.locator(".concert-open").first().click();
    await expect(page.locator(".concert-sheet")).toBeVisible();
  },
  "a song's sheet": async (page) => {
    await page.goto("/");
    await page.locator(".recent-panel .track-open").first().click();
    await expect(page.locator(".hold-menu")).toBeVisible();
  },
  // Up to 1200px; a wider screen's bar has it all.
  "the full player": async (page) => {
    await page.setViewportSize({ width: 412, height: 839 });
    await page.goto("/#/shows");
    await page.locator(".player-track").click();
    await expect(page.locator(".full-player")).toBeVisible();
  },
  connect: async (page) => {
    await page.setViewportSize({ width: 412, height: 839 });
    await page.goto("/#/shows");
    await page.locator(".player-track").click();
    await page.locator(".full-output").click();
    await expect(page.getByRole("dialog", { name: "Connect" })).toBeVisible();
  },
  "settings, alarm on": async (page) => {
    await page.goto("/#/settings");
    await page.getByRole("switch", { name: "Radio alarm" }).click();
    await expect(page.getByText("Wake up to")).toBeVisible();
  },
  "the alarm ringing": async (page) => {
    await page.clock.install({ time: new Date("2026-10-23T06:59:00-04:00") });
    await page.goto("/#/settings");
    await page.getByRole("switch", { name: "Radio alarm" }).click();
    await page.clock.runFor(75000);
    await expect(page.locator(".alarm-ring")).toBeVisible();
  },
};

// Behind their button; on a wide screen they are always open beside the list.
async function openFilters(page) {
  await expect(page.locator(".concert-row").first()).toBeVisible();
  const button = page.getByRole("button", { name: /^Filters/ });
  if (await button.isVisible()) await button.click();
  await expect(page.locator(".range-calendar:visible")).toHaveCount(1);
}

for (const theme of ["light", "dark"]) {
  for (const [name, open] of Object.entries(VIEWS)) {
    test(`no accessibility problems: ${name}, ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await open(page);
      // Let fades and the artwork's colors settle.
      await settle(page);
      // A full-player spring is driven by JavaScript, not CSS animations.
      const full = page.locator(".full-player");
      if (await full.isVisible()) {
        await expect
          .poll(() => full.evaluate((el) => Math.abs(el.getBoundingClientRect().top)))
          .toBeLessThan(1);
      }
      // Optional visual QA captures the same fixture state axe checks.
      if (process.env.WXPN_AUDIT_SCREENSHOTS) {
        const folder = process.env.WXPN_AUDIT_SCREENSHOTS;
        mkdirSync(folder, { recursive: true });
        const slug = name.replace(/[^a-z0-9]+/gi, "-");
        await page.screenshot({
          path: `${folder}/${test.info().project.name}-${theme}-${slug}.png`,
        });
      }
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const found = violations.map(
        (v) =>
          `${v.id} (${v.impact}): ${v.help}\n` +
          v.nodes
            .slice(0, 4)
            .map((n) => `  ${n.target.join(" ")} — ${n.failureSummary?.split("\n")[1] || ""}`)
            .join("\n"),
      );
      expect(found, found.join("\n\n")).toEqual([]);
    });
  }
}
