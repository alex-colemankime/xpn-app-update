// Touch gestures on a phone: press and hold for a menu, pull a sheet down to
// close it, pull down to refresh. Each has a button too; these check the gestures themselves.
import { test, expect, settle } from "./fixtures.mjs";

test.skip(({ isMobile }) => !isMobile, "touch only");

// A touch along `points` ([x, y] pairs) on the element `selector` finds,
// `holdMs` after it lands before it moves, `stepMs` between moves, and
// `restMs` held still after the last move before it lifts. `end` is how the
// touch ends: "touchend", or "touchcancel" when the system takes it away.
const touch = (
  page,
  selector,
  points,
  { holdMs = 0, stepMs = 16, restMs = 0, end = "touchend" } = {},
) =>
  page.evaluate(
    async ({ selector, points, holdMs, stepMs, restMs, end }) => {
      const el = [...document.querySelectorAll(selector)].find((e) => e.checkVisibility());
      const at = ([x, y]) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const send = (type, p) =>
        el.dispatchEvent(
          new TouchEvent(type, {
            touches: type === "touchend" || type === "touchcancel" ? [] : [at(p)],
            changedTouches: [at(p)],
            bubbles: true,
            cancelable: true,
          }),
        );
      send("touchstart", points[0]);
      await wait(holdMs);
      for (const p of points.slice(1)) {
        await wait(stepMs);
        send("touchmove", p);
      }
      await wait(restMs);
      send(end, points[points.length - 1]);
    },
    { selector, points, holdMs, stepMs, restMs, end },
  );

// A sheet let go of springs back (useSheetDrag.js, frame by frame, not a CSS
// animation) and is at rest once its inline translate is cleared.
const atRest = (sheet) => expect.poll(() => sheet.evaluate((el) => el.style.translate)).toBe("");

test("press and hold a show in the schedule for its menu", async ({ page }) => {
  await page.goto("/#/shows");
  await expect(page.locator(".schedule-row").first()).toBeVisible();
  await touch(page, ".schedule-row", [[200, 400]], { holdMs: 600 });
  const menu = page.locator(".hold-menu");
  await expect(menu).toBeVisible();
  // The lift that ended the hold didn't also open the show.
  await expect(page.locator("dialog .show-detail-hero")).toHaveCount(0);
  await menu.getByRole("button", { name: "Follow show" }).click();
  await expect(menu).toBeHidden();
  // A tap still opens the show, as before.
  await page.locator(".schedule-row").first().click();
  await expect(page.locator(".detail-dialog")).toBeVisible();
});

test("a show's sheet closes when pulled down, and stays for a nudge", async ({ page }) => {
  await page.goto("/#/shows/show/worldcafe");
  const sheet = page.getByRole("dialog", { name: "World Cafe" });
  await expect(sheet).toBeVisible();
  await settle(page, sheet); // opened all the way
  const down = (by) =>
    touch(
      page,
      ".detail-dialog .dialog-header",
      Array.from({ length: 8 }, (_, i) => [200, 300 + (by * i) / 7]),
      { stepMs: 40 },
    );
  await down(30);
  await atRest(sheet);
  await expect(sheet).toBeVisible();
  await down(320);
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/#\/shows$/);
});

test("the mini player pulled up opens full size, and pulled down goes back", async ({ page }) => {
  await page.goto("/#/shows");
  const full = page.getByRole("dialog", { name: "Player" });
  const pull = (selector, from, to) =>
    touch(
      page,
      selector,
      Array.from({ length: 9 }, (_, i) => [200, from + ((to - from) * i) / 8]),
      { stepMs: 40, restMs: 100 },
    );
  const { y } = await page.locator(".player-bar").boundingBox();
  // A nudge isn't enough.
  await pull(".player-track", y + 20, y - 40);
  await expect(full).toHaveCount(0);
  await pull(".player-track", y + 20, y - 300);
  await atRest(full);
  await expect(full).toBeVisible();
  expect((await full.boundingBox()).y).toBe(0);
  await pull(".full-art", 200, 230);
  await atRest(full);
  await expect(full).toBeVisible();
  await pull(".full-art", 200, 600);
  await expect(full).toHaveCount(0);
  await expect(page.locator(".player-bar")).toBeVisible();
});

// Wait for the transition to finish and then check the actual selected
// highlight, rather than just checking the active icon or transient animation.
async function selectedLens(page, name) {
  const nav = page.locator(".mobile-nav");
  const active = nav.getByRole("button", { name, exact: true });
  const lens = nav.locator(".tab-lens");
  await expect(active).toHaveAttribute("aria-current", "page");
  await expect(lens).toHaveCSS("opacity", "1");
  await expect
    .poll(async () => {
      const [a, b] = await Promise.all([active.boundingBox(), lens.boundingBox()]);
      return Math.abs(a.x + a.width / 2 - b.x - b.width / 2);
    })
    .toBeLessThan(2);
  await page.waitForTimeout(350);
  await expect(lens).toHaveCSS("opacity", "1");
}

test("the selected lens persists on load, tap, history and reload", async ({ page }) => {
  await page.goto("/#/shows");
  await selectedLens(page, "Shows");
  const nav = page.locator(".mobile-nav");
  await nav.getByRole("button", { name: "Favorites" }).click();
  await selectedLens(page, "Favorites");
  await page.goBack();
  await selectedLens(page, "Shows");
  await page.reload();
  await selectedLens(page, "Shows");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(nav.locator(".tab-lens")).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "Close settings" }).click();
  await selectedLens(page, "Shows");
});

test("the selected lens persists in dark mode and with reduced motion", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/#/shows");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await selectedLens(page, "Shows");
  await page.locator(".mobile-nav").getByRole("button", { name: "Favorites" }).click();
  await selectedLens(page, "Favorites");
  await expect(page.locator(".tab-lens")).toHaveCSS("transition-property", "none");
});

test("the selected lens aligns with all tabs on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/#/listen");
  await selectedLens(page, "Listen");
  for (const name of ["Shows", "Discover", "Concerts", "Favorites", "Listen"]) {
    await page.locator(".mobile-nav").getByRole("button", { name, exact: true }).click();
    await selectedLens(page, name);
  }
});

test("a finger along the tabs picks the one it lets go of", async ({ page }) => {
  await page.goto("/#/shows");
  const middle = async (name) => {
    const box = await page.locator(".mobile-nav").getByRole("button", { name }).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const [from, to] = [await middle("Shows"), await middle("Favorites")];
  await selectedLens(page, "Shows");
  await touch(page, ".mobile-nav button.active", [from, [from[0] + 40, from[1]], to], {
    end: "touchcancel",
  });
  await selectedLens(page, "Shows");
  await expect(page).toHaveURL(/#\/shows$/);
  await touch(page, ".mobile-nav button.active", [from, [from[0] + 40, from[1]], to]);
  await expect(page).toHaveURL(/#\/favorites$/);
  await selectedLens(page, "Favorites");
});

test("a sheet pulled down whose touch is cancelled settles back open", async ({ page }) => {
  await page.goto("/#/shows/show/worldcafe");
  const sheet = page.getByRole("dialog", { name: "World Cafe" });
  await expect(sheet).toBeVisible();
  await settle(page, sheet); // opened all the way
  await touch(
    page,
    ".detail-dialog .dialog-header",
    Array.from({ length: 8 }, (_, i) => [200, 300 + (320 * i) / 7]),
    { stepMs: 40, end: "touchcancel" },
  );
  await atRest(sheet);
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/#\/shows\/show\/worldcafe$/);
  // Back in place, not left hanging partway down.
  expect(await sheet.evaluate((el) => el.style.translate)).toBe("");
});

test("a sideways drag across the schedule leaves the day and the view alone", async ({ page }) => {
  // Days and views are chosen by their keys only: a swipe that decided when
  // the finger lifted never followed it, so it is gone.
  await page.goto("/#/shows");
  const days = page.getByRole("group", { name: "Schedule day" });
  await days.getByRole("button", { name: /^Monday/ }).click();
  await touch(page, ".schedule-row", [
    [120, 400],
    [300, 400],
  ]);
  await expect(days.getByRole("button", { name: /^Monday/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByLabel("Browse shows").getByRole("button", { name: "Schedule" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("pulling down at the top of Listen reads the songs again", async ({ page }) => {
  await page.goto("/#/listen");
  await expect(page.locator(".recent-panel")).toBeVisible();
  let reads = 0;
  page.on("request", (r) => {
    if (/playlist\/json|nowplaying\//.test(r.url())) reads++;
  });
  await touch(
    page,
    'section[aria-label="Listen live"] .now-stage',
    Array.from({ length: 10 }, (_, i) => [200, 150 + i * 22]),
  );
  const spinner = page.locator('section[aria-label="Listen live"] .pull-refresh');
  await expect(spinner).toHaveAttribute("data-state", "loading");
  await expect.poll(() => reads).toBeGreaterThan(0);
  await expect(spinner).not.toHaveAttribute("data-state", /./);
});

test("a song's row opens its sheet, about the song and with no offer to connect", async ({
  page,
}) => {
  await page.goto("/");
  const row = page.locator(".recent-panel .track-open").first();
  await row.click();
  const sheet = page.locator(".hold-menu");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Save to Favorites" })).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Listen on Spotify" })).toHaveAttribute(
    "href",
    /^https:\/\/open\.spotify\.com\/search\//,
  );
  await expect(sheet.getByRole("link", { name: "Listen on Apple Music" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Share song" })).toBeVisible();
  await expect(sheet.getByText(/Connect/)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("a sheet pulled down quickly, then held still before letting go, settles back", async ({
  page,
}) => {
  await page.goto("/#/shows/show/worldcafe");
  const sheet = page.getByRole("dialog", { name: "World Cafe" });
  await expect(sheet).toBeVisible();
  await settle(page, sheet); // opened all the way
  // 100px in about 100ms (a throw, were it let go then), then a second still.
  await touch(
    page,
    ".detail-dialog .dialog-header",
    Array.from({ length: 7 }, (_, i) => [200, 300 + (100 * i) / 6]),
    { stepMs: 16, restMs: 1000 },
  );
  await atRest(sheet);
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/#\/shows\/show\/worldcafe$/);
});

test("a tap on a song sheet's shade closes it, and does nothing to what is under it", async ({
  page,
}) => {
  await page.goto("/");
  const xpn2 = page.getByLabel("Radio station").getByRole("button", { name: "XPN2" });
  await expect(xpn2).toHaveAttribute("aria-pressed", "false");
  // The song's sheet from Listen's "···", which leaves the screen where it is.
  await page
    .getByRole("button", { name: /^More for / })
    .first()
    .click();
  const sheet = page.locator(".hold-menu");
  await expect(sheet).toBeVisible();
  await settle(page, sheet); // opened all the way
  // XPN2, at the top of the screen, is under the shade: tapping there only
  // closes the sheet; the station stays as it was.
  const box = await xpn2.boundingBox();
  expect(box.y).toBeGreaterThan(0);
  expect(box.y + box.height).toBeLessThan((await sheet.boundingBox()).y);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(sheet).toBeHidden();
  await settle(page);
  await expect(xpn2).toHaveAttribute("aria-pressed", "false");
});

test("holding a song again keeps its sheet open", async ({ page }) => {
  await page.goto("/#/listen");
  await expect(page.locator(".recent-panel .track-open").first()).toBeVisible();
  await touch(page, ".recent-panel .track-open", [[200, 600]], { holdMs: 600 });
  const sheet = page.locator(".hold-menu");
  await expect(sheet).toBeVisible();
  // Held again: holding means open, so it stays (a tap on it is what
  // closes it).
  await touch(page, ".recent-panel .track-open", [[200, 600]], { holdMs: 600 });
  await settle(page, sheet);
  await expect(sheet).toBeVisible();
});

test("A second finger releases an interrupted gesture", async ({ page }) => {
  const interrupt = async (selector, dx, dy) =>
    page
      .locator(selector)
      .first()
      .evaluate(
        (el, [dx, dy]) => {
          const { x, y } = el.getBoundingClientRect();
          const finger = (identifier, deltaX, deltaY) =>
            new Touch({
              identifier,
              target: el,
              clientX: x + 20 + deltaX,
              clientY: y + 20 + deltaY,
            });
          const send = (type, touches) =>
            el.dispatchEvent(
              new TouchEvent(type, {
                touches,
                changedTouches: touches,
                bubbles: true,
                cancelable: true,
              }),
            );
          send("touchstart", [finger(1, 0, 0)]);
          send("touchmove", [finger(1, dx, dy)]);
          send("touchstart", [finger(1, dx, dy), finger(2, 10, 10)]);
          send("touchend", []);
        },
        [dx, dy],
      );
  await page.goto("/#/shows");
  await interrupt(".mobile-nav button.active", 120, 0);
  await expect(page.locator(".mobile-nav[data-held],.mobile-nav [data-under]")).toHaveCount(0);
  await selectedLens(page, "Shows");
  await interrupt(".player-track", 0, -130);
  await expect(page.locator(".full-player")).toHaveCount(0);
  await page.goto("/#/shows/show/worldcafe");
  await page.locator(".dialog-header").waitFor();
  await interrupt(".dialog-header", 0, 100);
  await atRest(page.locator(".detail-dialog"));
  await page.keyboard.press("Escape");
  await page.goto("/#/listen");
  await interrupt(".now-stage", 0, 170);
  await expect(page.locator(".pull-refresh[data-state=pulling]")).toHaveCount(0);
});
