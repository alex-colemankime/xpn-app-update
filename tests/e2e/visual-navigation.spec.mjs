// Screen-level checks at the actual rendered control, not just DOM presence.
// A background or overlay may leave a control "visible" to an accessibility
// selector while covering its pixels and intercepting touches.
import { mkdirSync } from "node:fs";
import { test, expect, routeListings, json, eastern, settle } from "./fixtures.mjs";

test.skip(({ isMobile }) => !isMobile, "upright phone tab bar");

const fixtureCover = "https://art.example/contrast.svg";
const artist = "Orchestra of Many Artists Featuring the Longest Possible Band Name";
const sizes = [
  { name: "regular", width: 390, height: 844, inset: true },
  { name: "compact", width: 320, height: 568 },
  { name: "large-type", width: 320, height: 568, enlarged: true },
];

async function hitTargets(page, selectors, requireVisible = false) {
  return page.evaluate(
    ({ selectors, requireVisible }) => {
      const hidden = (el) =>
        !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ||
        Number(getComputedStyle(el).opacity) < 0.9;
      const failures = [];
      for (const el of document.querySelectorAll(selectors)) {
        if (hidden(el)) {
          if (requireVisible)
            failures.push({
              label: el.getAttribute("aria-label") || el.textContent.trim(),
              reason: "hidden",
            });
          continue;
        }
        const { x, y, width, height } = el.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        if (
          x < -1 ||
          x + width > innerWidth + 1 ||
          y < -1 ||
          y + height > innerHeight + 1 ||
          !el.contains(hit)
        ) {
          failures.push({
            label: el.getAttribute("aria-label") || el.textContent.trim(),
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(width),
            height: Math.round(height),
            hit: hit?.className?.baseVal ?? hit?.className ?? null,
          });
        }
      }
      return failures;
    },
    { selectors, requireVisible },
  );
}

async function capture(page, label) {
  if (!process.env.WXPN_AUDIT_SCREENSHOTS) return;
  mkdirSync(process.env.WXPN_AUDIT_SCREENSHOTS, { recursive: true });
  await page.screenshot({
    path: `${process.env.WXPN_AUDIT_SCREENSHOTS}/${label}.png`,
    animations: "allow",
  });
}

for (const theme of ["light", "dark"]) {
  for (const size of sizes) {
    test(`rendered nav, header and player remain usable: ${theme}, ${size.name}`, async ({
      page,
    }) => {
      test.setTimeout(120000);
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "no-preference" });
      await routeListings(page);
      const song = {
        song: "A Very Long Song Title With Several Words",
        artist,
        album: "Album",
        image: fixtureCover,
      };
      await page.route(/playlist\/json\/\d{4}/, (route) =>
        json(route, [{ ...song, timeslice: eastern(Date.now() - 30000) }]),
      );
      await page.route(/nowplaying\/.*\.json/, (route) =>
        json(route, [{ ...song, duration: "03:30" }]),
      );
      await page.route(fixtureCover, (route) =>
        route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          headers: { "access-control-allow-origin": "*" },
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#4f58b0"/></svg>',
        }),
      );
      await page.goto("/#/shows");
      if (size.inset)
        await page.addStyleTag({
          content: ":root { --safe-area-inset-top: 47px; --safe-area-inset-bottom: 34px; }",
        });
      if (size.enlarged)
        await page.evaluate(() => (document.documentElement.style.fontSize = "22px"));
      const nav = page.locator(".mobile-nav");
      const selectors = ".topbar button, .topbar a, .mobile-nav button";
      const check = async (screen) => {
        await expect(page.locator(".main-shell")).toHaveAttribute("data-screen", screen);
        await page.evaluate(() => window.scrollTo(0, 0));
        // Header and tab hit targets must remain above the entering screen in
        // the very first frames AND after the 140ms transition has finished.
        await expect(page.locator(".topbar button, .topbar a")).toHaveCount(3);
        await expect(nav.getByRole("button")).toHaveCount(5);
        const during = [];
        for (let i = 0; i < 5; i++) {
          during.push(...(await hitTargets(page, selectors, true)));
          await page.waitForTimeout(35);
        }
        expect(during, `${screen} during navigation`).toEqual([]);
        await settle(page);
        await expect
          .poll(() => hitTargets(page, selectors, true), { message: `${screen} at rest` })
          .toEqual([]);
        await expect
          .poll(() => page.locator("html").evaluate((el) => el.scrollWidth - innerWidth))
          .toBeLessThanOrEqual(1);
        await expect
          .poll(() =>
            page
              .locator(".main-shell")
              .evaluate((el) => el.getBoundingClientRect().height - innerHeight),
          )
          .toBeGreaterThanOrEqual(-1);
        const bar = page.locator(".player-bar");
        if (screen !== "listen") await expect(bar).toBeVisible();
        if (!(await bar.isHidden())) {
          await expect
            .poll(() => hitTargets(page, ".player-bar button"), {
              message: `${screen} mini player`,
            })
            .toEqual([]);
        }
        if (screen !== "settings") {
          const current = nav.locator('[aria-current="page"]');
          await expect(current).toHaveCount(1);
          await expect(nav.locator(".tab-lens")).toHaveCSS("opacity", "1");
        }
        await capture(page, `${theme}-${size.name}-${screen}`);
      };
      await check("shows");
      await nav.getByRole("button", { name: "Discover", exact: true }).click();
      await check("stories");
      await page
        .getByRole("group", { name: "Discover view" })
        .getByRole("button", { name: "Watch" })
        .click();
      await check("videos");
      await nav.getByRole("button", { name: "Concerts", exact: true }).click();
      await check("concerts");
      await nav.getByRole("button", { name: "Favorites", exact: true }).click();
      await check("favorites");
      // Full player over an empty screen, then back to it.
      await page.locator(".player-track").click();
      const full = page.getByRole("dialog", { name: "Player" });
      await expect(full).toBeVisible();
      await settle(page, full);
      // This player uses a JavaScript spring, so CSS-animation settling alone
      // is insufficient. Wait until it covers the viewport and never capture
      // a half-open sheet as the final state.
      await expect
        .poll(() =>
          full.evaluate((el) => {
            const rect = el.getBoundingClientRect();
            return Math.abs(rect.top) < 1 && Math.abs(rect.bottom - innerHeight) < 2;
          }),
        )
        .toBe(true);
      await expect.poll(() => hitTargets(page, ".full-player .full-head button", true)).toEqual([]);
      await capture(page, `${theme}-${size.name}-full-player`);
      await full.getByRole("button", { name: "Close the player" }).click();
      await expect(full).toBeHidden();
      await check("favorites");
      await nav.getByRole("button", { name: "Listen", exact: true }).click();
      await check("listen");
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await check("settings");
      const connect = page
        .locator(".main-shell")
        .getByRole("button", { name: "Play on another device" });
      if (await connect.isVisible()) {
        // Open only the app's own sheet. No external picker or device is used.
        await connect.click();
        const output = page.getByRole("dialog", { name: "Connect" });
        await expect(output).toBeVisible();
        await settle(page, output);
        await expect
          .poll(() =>
            output.evaluate((el) => {
              const rect = el.getBoundingClientRect();
              return (
                rect.x >= -1 &&
                rect.right <= innerWidth + 1 &&
                rect.y >= -1 &&
                rect.bottom <= innerHeight + 1
              );
            }),
          )
          .toBe(true);
        await expect
          .poll(() =>
            hitTargets(
              page,
              ".output-sheet .dialog-header button, .output-sheet .output-system",
              true,
            ),
          )
          .toEqual([]);
        await capture(page, `${theme}-${size.name}-connect`);
        await output.getByRole("button", { name: "Close" }).click();
        await expect(output).toBeHidden();
        await check("settings");
      }
      await page.getByRole("button", { name: "Close settings" }).click();
      await check("listen");
    });
  }
}
