// The main journeys, in the built app: listen, change station, save a song
// and find it again, open a show, change a setting, follow a link.
import { artField, recordVars, themeTints } from "../../art-tint.js";
import { test, expect, json, routeListings, eastern, settle } from "./fixtures.mjs";
import { EVENTS, SONGS, STORIES, VIDEOS } from "./fixtures.mjs";

const bottomOf = async (locator) => {
  const { y, height } = await locator.boundingBox();
  return y + height;
};

// An iPhone 14's screen, with its status bar and home indicator.
async function asIphone(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addStyleTag({
    content: ":root { --safe-area-inset-top: 47px; --safe-area-inset-bottom: 34px; }",
  });
}

// An iPhone 17 Pro held sideways: iOS keeps this much clear at both ends,
// whichever of them has the camera.
const CAMERA = 62;
async function heldSideways(page) {
  await page.setViewportSize({ width: 874, height: 402 });
  const phone = await page.context().newCDPSession(page);
  await phone.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { left: CAMERA, right: CAMERA, bottom: 20 },
  });
}

test("Listen plays the station and shows what played", async ({ page }) => {
  await page.goto("/");
  const main = page.locator("main");
  await expect(main.getByText(SONGS[1][0])).toBeVisible();
  await main.getByRole("button", { name: /Listen live/ }).click();
  await expect(main.getByRole("button", { name: /^Pause/ })).toBeVisible();
  // The record turns while the station plays, and only then; never for someone
  // who asked for less motion.
  const record = () =>
    main.locator(".hero-play .record").evaluate((el) => {
      const { animationName, animationPlayState } = getComputedStyle(el, "::after");
      return `${animationName} ${animationPlayState}`;
    });
  expect(await record()).toBe("turn running");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await record()).toMatch(/^none \w+$/);
  await page.emulateMedia({ reducedMotion: null });
  await main.getByRole("button", { name: /^Pause/ }).click();
  await expect(main.getByRole("button", { name: /Listen live/ })).toBeVisible();
  expect(await record()).toBe("turn paused");
});

test("changing station", async ({ page }) => {
  await page.goto("/");
  // The station keys are toggle buttons (aria-pressed).
  const xpn2 = page.getByRole("button", { name: "XPN2", exact: true }).first();
  await xpn2.click();
  await expect(xpn2).toHaveAttribute("aria-pressed", "true");
});

test("a saved song is in Favorites", async ({ page }) => {
  await page.goto("/");
  const song = SONGS[2][0];
  await page
    .locator("main")
    .getByRole("button", { name: new RegExp(`Save ${song}`) })
    .first()
    .click();
  await page.goto("/#/favorites");
  // Screens not in front stay in the page, hidden; look only at Favorites.
  await expect(page.getByRole("region", { name: "Favorites" }).getByText(song)).toBeVisible();
});

test("a double tap on the artwork hearts the song, and never unhearts it", async ({ page }) => {
  await page.goto("/");
  const song = SONGS[0][0];
  const heart = page
    .locator(".hero-keys")
    .getByRole("button", { name: new RegExp(`Save ${song}`) });
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await page.locator(".now-art").dblclick();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await page.locator(".now-art").dblclick();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await page.goto("/#/favorites");
  await expect(page.getByRole("region", { name: "Favorites" }).getByText(song)).toBeVisible();
});

test("each screen keeps its place, and its tab again goes to the top", async ({ page }) => {
  await page.goto("/#/shows");
  const nav = page.getByRole("navigation");
  // All shows, which is long every day of the week (today's schedule can be
  // too short to scroll 400px on a weekend).
  await page.getByLabel("Browse shows").getByRole("button", { name: "All shows" }).click();
  await expect(page.locator(".show-card").first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
  await nav.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await nav.getByRole("button", { name: "Shows", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
  await nav.getByRole("button", { name: "Shows", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  // Back (the browser's, or Android's) returns to where the screen was too.
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(300);
  await nav.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(300);
});

test("a show opens, can be followed, and closes", async ({ page }) => {
  await page.goto("/#/shows");
  // Shows opens on today's schedule; every show is under All shows.
  await page.getByLabel("Browse shows").getByRole("button", { name: "All shows" }).click();
  await page
    .getByRole("button", { name: /World Cafe/ })
    .first()
    .click();
  const sheet = page.getByRole("dialog", { name: "World Cafe" });
  await expect(sheet.locator(".show-hosts")).toContainText("with Raina Douris");
  await sheet.getByRole("button", { name: /Follow show/ }).click();
  await expect(sheet.getByRole("button", { name: /Following/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("Shows opens on the schedule", async ({ page }) => {
  await page.goto("/#/shows");
  await expect(
    page.getByLabel("Browse shows").getByRole("button", { name: "Schedule" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("the seven days keep to one row on a narrow phone", async ({ page }) => {
  const oneRow = async (name) => {
    const days = page.getByRole("group", { name }).getByRole("button");
    await expect(days).toHaveCount(7);
    for (const width of [320, 360, 384]) {
      await page.setViewportSize({ width, height: 780 });
      const rows = await days.evaluateAll((all) => new Set(all.map((day) => day.offsetTop)).size);
      expect(rows, `${name} at ${width}px`).toBe(1);
    }
  };
  await page.goto("/#/shows");
  await oneRow("Schedule day");
  await page.goto("/#/settings");
  await page.getByRole("switch", { name: "Radio alarm" }).click();
  await oneRow("Repeat alarm on");
});

test("a link to a show opens its sheet", async ({ page }) => {
  await page.goto("/#/shows/show/funky");
  await expect(page.getByRole("dialog", { name: "Funky Friday" })).toBeVisible();
});

test("the dark theme is kept", async ({ page }) => {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

// The phone is in light mode and the app is set to dark, with the bridge
// Capacitor gives these plugins there. What each is told is kept, but for the
// phone's own requests to other sites (net.js), which the test's routes answer.
async function inPhoneApp(page, bridge, plugins) {
  await page.addInitScript(
    ([bridge, plugins]) => {
      localStorage.setItem("xpn.appearance", '"dark"');
      Object.assign(window, bridge);
      window.sent = [];
      window.listeners = {}; // by event, for what the phone tells the page
      window.Capacitor = {
        PluginHeaders: Object.entries({ CapacitorHttp: "get", ...plugins }).map(
          ([name, methods]) => ({
            name,
            methods: ["addListener", methods].flat().map((method) => ({
              name: method,
              rtype: method === "addListener" ? "" : "promise",
            })),
          }),
        ),
        nativePromise: async (plugin, method, options) => {
          if (plugin === "YouTubePlayer" && window.holdYouTube) {
            window.sent.push([method, options]);
            return new Promise((resolve) => {
              if (method === "open") window.resolvePlayer = resolve;
              if (method === "close")
                window.resolveDismiss = () => {
                  window.resolvePlayer?.();
                  resolve();
                };
            });
          }
          if (plugin !== "CapacitorHttp") return void window.sent.push([plugin, options]);
          const answer = await fetch(options.url);
          return { status: answer.status, data: await answer.text() };
        },
        nativeCallback: async (plugin, method, { eventName }, listener) =>
          void (window.listeners[eventName] = listener),
      };
    },
    [bridge, plugins],
  );
  await page.goto("/#/settings");
  return () => page.evaluate(() => window.sent);
}

test("in the Android app, the system's bars follow the app's theme, not the phone's", async ({
  page,
}) => {
  const sent = await inPhoneApp(
    page,
    { androidBridge: {} },
    { SystemBars: "setStyle", PageColor: "set" },
  );
  const dark = [
    ["SystemBars", { style: "DARK" }],
    ["PageColor", { color: "#161513" }],
  ];
  const light = [
    ["SystemBars", { style: "LIGHT" }],
    ["PageColor", { color: "#f5f5f3" }],
  ];
  await expect.poll(sent).toEqual(dark);
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect.poll(sent).toEqual([...dark, ...light]);
});

test("in the iPhone app, so does what iOS draws, or the phone with Automatic", async ({ page }) => {
  const sent = await inPhoneApp(
    page,
    { webkit: { messageHandlers: { bridge: {} } } },
    { SystemBars: "setStyle", Appearance: "set" },
  );
  const dark = [
    ["SystemBars", { style: "DARK" }],
    ["Appearance", { appearance: "dark" }],
  ];
  const automatic = [
    ["SystemBars", { style: "LIGHT" }],
    ["Appearance", { appearance: "system" }],
  ];
  await expect.poll(sent).toEqual(dark);
  await page.getByRole("button", { name: "Automatic", exact: true }).click();
  await expect.poll(sent).toEqual([...dark, ...automatic]);
});

test("in the light theme, the clock is white while a video's black is behind it", async ({
  page,
}) => {
  await routeListings(page);
  const sent = await inPhoneApp(
    page,
    { webkit: { messageHandlers: { bridge: {} } } },
    { SystemBars: "setStyle" },
  );
  const clock = async () => (await sent()).at(-1)[1];
  const black = { style: "LIGHT" };
  const white = { style: "DARK", bar: "StatusBar" };
  await asIphone(page);
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect.poll(clock).toEqual(black);
  await page.evaluate((id) => (location.hash = `#/videos/video/${id}`), VIDEOS[0].id);
  const close = page.getByRole("button", { name: "Close video" });
  await expect(close).toBeVisible();
  await expect.poll(clock).toEqual(white);
  // On a tablet held sideways the page's own color is behind it, and the
  // close key starts below it.
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect.poll(clock).toEqual(black);
  expect((await close.boundingBox()).y).toBeGreaterThanOrEqual(47);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(clock).toEqual(white);
  await close.click();
  await expect.poll(clock).toEqual(black);
});

test("in the iPhone app, Listen live stays in view, or the mini player comes, when the safe areas arrive late", async ({
  page,
}) => {
  // An artist and album that take two lines.
  const song = { song: "We The People (Live)", artist: "Guitar Shorty", image: "" };
  song.album = "Guitar Shorty Live Birmingham Alabama";
  song.timeslice = eastern(Date.now() - 60000);
  await page.route(/playlist\/json\/\d{4}-\d\d-\d\d\.json/, (route) => json(route, [song]));
  await inPhoneApp(page, { webkit: { messageHandlers: { bridge: {} } } }, {});
  const phone = await page.context().newCDPSession(page);
  const safeAreas = (top, bottom) =>
    phone.send("Emulation.setSafeAreaInsetsOverride", { insets: { top, bottom } });
  const listen = page.locator("main").getByRole("button", { name: /^Listen live/ });
  const mini = page.getByRole("contentinfo", { name: "Radio player" });
  // How far Listen live is above the tab bar.
  const room = async () =>
    (await page.locator(".mobile-nav").boundingBox()).y - (await bottomOf(listen));

  // An iPhone 13 mini: the artwork gives way.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate(() => (location.hash = "#/listen"));
  await expect(listen).toBeVisible();
  await safeAreas(50, 34);
  await expect.poll(room).toBeGreaterThan(0);
  await expect(mini).toBeHidden();

  // An iPhone SE, the smallest.
  await page.setViewportSize({ width: 375, height: 667 });
  await safeAreas(20, 0);
  await expect.poll(room).toBeGreaterThan(0);
  await expect(mini).toBeHidden();

  // Artwork can still give way at 600px, even after safe areas arrive.
  await safeAreas(0, 0);
  await page.setViewportSize({ width: 375, height: 600 });
  await expect(mini).toBeHidden();
  await safeAreas(50, 34);
  await expect.poll(room).toBeGreaterThan(0);
  await expect(mini).toBeHidden();
  // The fallback still works when even the smallest artwork cannot fit.
  await page.setViewportSize({ width: 375, height: 440 });
  await expect.poll(room).toBeLessThan(0);
  await expect(mini).toBeVisible();
});

test("in the phone apps, the station can ask for a newer version, once", async ({ page }) => {
  await page.route(/\/updates\.json/, (route) =>
    json(route, {
      updates: [],
      config: { update: { minVersion: "99", ios: "https://apps.apple.com/app/id1" } },
    }),
  );
  await inPhoneApp(page, { webkit: { messageHandlers: { bridge: {} } } }, {});
  const sheet = page.getByRole("dialog", { name: "Update WXPN" });
  await expect(sheet.getByRole("button", { name: "Update", exact: true })).toBeVisible();
  // As tall as its words, not the whole screen, on every size.
  await settle(page, sheet);
  expect((await sheet.boundingBox()).height).toBeLessThan(320);
  await sheet.getByRole("button", { name: "Not now" }).click();
  await expect(sheet).toBeHidden();
  const askedAgain = page.waitForResponse(/\/updates\.json/);
  await page.reload();
  await (await askedAgain).finished();
  await expect(page.getByRole("button", { name: "Dark", exact: true })).toBeVisible();
  await settle(page);
  await expect(sheet).toBeHidden();
});

test("on Android, a Cast device just chosen plays the station; one already on is left as it is", async ({
  page,
}) => {
  const sent = await inPhoneApp(page, { androidBridge: {} }, { Cast: ["load", "pause"] });
  await page.waitForFunction(() => window.listeners.session && window.listeners.status);
  const phone = (event, data) =>
    page.evaluate(([event, data]) => window.listeners[event](data), [event, data]);
  const main = page.locator("main");
  const listen = main.getByRole("button", { name: /^Listen live/ });
  const pause = main.getByRole("button", { name: /^Pause/ });
  await page.evaluate(() => (location.hash = "#/listen"));

  // Still on when the app opens, or back after a gap in the Wi-Fi.
  await phone("session", { connected: true, resumed: true, device: "Kitchen" });
  await phone("status", { playing: true });
  await expect(pause).toBeVisible();
  await phone("status", { playing: false });
  await expect(listen).toBeVisible();
  expect(await sent()).toEqual([]);

  // Its volume isn't the app's to set.
  const volume = page.locator("main").getByRole("slider", { name: "Volume" });
  await page.evaluate(() => (location.hash = "#/settings"));
  await expect(volume).toBeHidden();
  await phone("session", { connected: false });
  await expect(volume).toBeVisible();
  await page.evaluate(() => (location.hash = "#/listen"));

  await phone("session", { connected: true, resumed: false, device: "Kitchen" });
  await expect(page.getByText("Playing on Kitchen")).toBeVisible();
  expect((await sent()).map(([plugin, { title }]) => [plugin, title])).toEqual([["Cast", "WXPN"]]);
  await phone("session", { connected: false });
  await expect(listen).toBeVisible();

  // One that can't be reached leaves the phone playing, and says so.
  await listen.click();
  await expect(pause).toBeVisible();
  await phone("session", { connected: false, failed: true });
  await expect(page.getByText("Couldn’t connect to that device")).toBeVisible();
  await expect(pause).toBeVisible();
});

test("an alarm whose station is off the air wakes you to WXPN", async ({ page }) => {
  // A Friday, just before the alarm's usual 7:00 (one switched on after its
  // time waits for the next day).
  await page.clock.install({ time: new Date("2026-10-23T06:59:40-04:00") });
  await page.route(/kidscornermp3hi/, (route) => route.fulfill({ status: 404, body: "" }));
  await page.addInitScript(() => localStorage.setItem("xpn.alarm.v1", '{"streamId":"homegrown"}'));
  await page.goto("/#/settings");
  await page.getByRole("switch", { name: "Radio alarm" }).click();
  // The browser checks every 15 seconds from switching on: the second check
  // (7:00:10) rings, and WXPN takes over ten seconds later.
  await page.clock.runFor(30000);
  const ring = page.getByRole("dialog", { name: "Radio alarm" });
  await expect(ring).toContainText("Homegrown");
  await page.clock.runFor(10000);
  await expect(ring.getByRole("alert")).toContainText("WXPN");
  await expect(page.getByText("Homegrown isn’t playing right now")).toBeVisible();
  // Up, and listening on.
  await ring.getByRole("button", { name: "Keep listening" }).click();
  await expect(ring).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pause WXPN" }).first()).toBeVisible();
});

test("in the iPhone app, the widget hears again within its 15 minutes, only while playing", async ({
  page,
}) => {
  await page.clock.install();
  const sent = await inPhoneApp(
    page,
    { webkit: { messageHandlers: { bridge: {} } } },
    { HomeWidget: "update" },
  );
  // Times it was told the same thing twice running.
  const repeats = async () => {
    const said = (await sent()).map((message) => JSON.stringify(message));
    return said.filter((message, i) => message === said[i - 1]).length;
  };
  await expect.poll(async () => (await sent()).length).toBeGreaterThan(0);
  await page.clock.runFor("25:00");
  expect(await repeats(), "at rest").toBe(0);
  await page.evaluate(() => (location.hash = "#/listen"));
  await page
    .locator("main")
    .getByRole("button", { name: /^Listen live/ })
    .click();
  await expect.poll(async () => (await sent()).at(-1)[1].playing).toBe(true);
  await page.clock.runFor("25:00");
  expect(await repeats(), "playing").toBeGreaterThan(0);
});

test("no errors on any screen", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const screens = ["listen", "favorites", "shows", "stories", "videos", "concerts", "settings"];
  for (const screen of screens) {
    await page.goto(`/#/${screen}`);
    await expect(page.locator("main")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("the station can switch a feature off and on again", async ({ page }) => {
  let off = ["concerts"];
  // Page routes take priority over the fixtures' catch-all.
  await page.route(/\/updates\.json/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ updates: [], config: { off } }),
    }),
  );
  await page.goto("/");
  const concertsTab = page.getByRole("button", { name: /^Concerts$/ });
  await expect(page.getByRole("button", { name: /^Shows$/ }).first()).toBeVisible();
  await expect(concertsTab).toHaveCount(0);
  // Switched back on: the next check (here, coming back to the app) brings it back.
  off = [];
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(concertsTab.first()).toBeVisible();
});

test("going offline says so, and coming back clears it", async ({ page, context }) => {
  await page.goto("/");
  const notice = page.getByRole("status").filter({ hasText: "You’re offline" });
  // Straight away, while the other screens are still loading in the
  // background: their loads wait for the connection rather than failing.
  await context.setOffline(true);
  await expect(notice).toBeVisible();
  await context.setOffline(false);
  await expect(notice).toBeHidden();
  // A screen whose code the drop cut off either loads now or says so on its
  // own; the app around it, and the player, carry on.
  await page.goto("/#/settings");
  const settings = page.getByRole("region", { name: "Settings" });
  await expect(
    settings
      .getByRole("heading", { name: "Settings", level: 1 })
      .or(settings.getByText("This screen didn’t load")),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByRole("contentinfo", { name: "Radio player" })).toBeVisible();
});

test("a show with a saved episode can be followed from Favorites", async ({ page, context }) => {
  await context.addInitScript(() => {
    const episode = {
      id: "f1",
      show: "funky",
      showName: "Funky Friday",
      title: "Funky Friday for October 2",
      date: "2026-10-02T22:00:00-04:00",
      savedAt: 1,
    };
    localStorage.setItem("xpn.favorites.v1", JSON.stringify({ episodes: { f1: episode } }));
  });
  await page.goto("/#/favorites");
  const favorites = page.getByRole("region", { name: "Favorites" });
  await favorites.getByRole("button", { name: "Shows", exact: true }).click();
  const group = favorites.getByRole("region", { name: "Funky Friday" });
  // Months are shortened AP style in a row ("Oct. 2"), so the date fits.
  await expect(group.getByText("Funky Friday for Oct. 2")).toBeVisible();
  await expect(group.getByText("Not following")).toBeVisible();
  const follow = group.getByRole("button", { name: "Follow Funky Friday" });
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await expect(group.getByText("Not following")).toBeHidden();
});

test("an archive episode plays from its row, and pauses from it", async ({ page, isMobile }) => {
  // Sleepy Hollow's page on xpn.org lists one broadcast (archive.js); the
  // other shows' pages are unavailable.
  await page.route(/xpn\.org\/program\/sleepy-hollow\//, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      headers: { "access-control-allow-origin": "*" },
      body: '<div data-track-url="https://media.xpn.org/archive/20261004060000_sh.mp3" data-track-title="Sleepy Hollow - 10.04.2026" data-track-guid="sh-1004"></div>',
    }),
  );
  await page.goto("/#/shows");
  await page.getByLabel("Browse shows").getByRole("button", { name: "Archive" }).click();
  const episode = "Sleepy Hollow, Sunday, October 4";
  await page.getByRole("button", { name: new RegExp(`^Play ${episode}`) }).click();
  const player = page.getByRole("contentinfo", { name: "Archive player" });
  await expect(player).toBeVisible();
  const pause = page.getByRole("button", { name: new RegExp(`^Pause ${episode}`) });
  await pause.click();
  await expect(pause).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: new RegExp(`^(Resume|Play) ${episode}`) }),
  ).toBeVisible();
  // On the episode's own page, play, the skips and the slider are on one line.
  await player.locator(".player-track").click();
  if (isMobile) await page.getByRole("button", { name: "About this episode" }).click();
  const middles = await page.locator(".episode-actions button").evaluateAll((keys) =>
    keys.map((key) => {
      const { top, height } = key.getBoundingClientRect();
      return Math.round(top + height / 2);
    }),
  );
  expect(middles).toHaveLength(3);
  expect(Math.max(...middles) - Math.min(...middles)).toBeLessThanOrEqual(3);
  const slider = page.locator(".episode-actions").getByRole("slider", { name: "Position" });
  expect((await slider.boundingBox()).width).toBeGreaterThan(110);
});

test("a link to a screen the station switched off opens Listen, and Back goes on back", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("xpn.remote-config", JSON.stringify({ off: ["concerts"] })),
  );
  await page.goto("/#/shows");
  await page.evaluate(() => (location.hash = "#/concerts"));
  await expect(page).toHaveURL(/#\/listen$/);
  await page.goBack();
  await expect(page).toHaveURL(/#\/shows$/);
});

test("a song's menu offers its archived broadcast on WXPN, not on XPN2", async ({
  page,
  context,
}) => {
  // A World Cafe broadcast that covers every song in the playlist, kept from
  // an earlier visit (archive.js; the shows' pages are unavailable). Both
  // stations' playlists list the same songs at the same times (fixtures.mjs).
  await context.addInitScript(
    (date) =>
      localStorage.setItem(
        "xpn.archive.cache",
        JSON.stringify({
          episodes: [
            {
              id: "worldcafe-test",
              show: "worldcafe",
              title: "Today",
              date,
              duration: 7200,
              audio: "https://media.xpn.org/archive/wc.mp3",
              aired: "2pm–4pm",
            },
          ],
        }),
      ),
    new Date(Date.now() - 3600000).toISOString(),
  );
  await page.goto("/");
  const recent = page.getByRole("region", { name: "Recently played" });
  const menu = page.getByRole("dialog", { name: new RegExp(`^${SONGS[1][0]} by`) });
  const hear = menu.getByRole("button", { name: "Hear it in World Cafe" });
  const openMenu = async (station) => {
    await expect(recent.getByText(station, { exact: true })).toBeVisible();
    await recent.locator(".track-open", { hasText: SONGS[1][0] }).click();
    await expect(menu.getByRole("button", { name: "Share song" })).toBeVisible();
  };

  await openMenu("WXPN");
  await expect(hear).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await page.getByRole("button", { name: "XPN2", exact: true }).first().click();
  await openMenu("XPN2");
  await expect(hear).toHaveCount(0);
});

test("concerts switched off by the station fetch no listings", async ({ page, context }) => {
  // Even with a saved song, whose artist's concerts would be announced.
  await context.addInitScript(() => {
    localStorage.setItem("xpn.remote-config", JSON.stringify({ off: ["concerts"] }));
    const id = "waxahatchee--right-back-to-it";
    const song = { id, title: "Right Back to It", artist: "Waxahatchee", savedAt: 1 };
    localStorage.setItem("xpn.favorites.v1", JSON.stringify({ songs: { [id]: song } }));
  });
  let listings = 0;
  page.on("request", (r) => /wp-json\/tribe\/events/.test(r.url()) && listings++);
  const songs = page.waitForResponse(/playlist\/json\//);
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Shows$/ }).first()).toBeVisible();
  // The launch's other reads have been made and answered, and the songs
  // shown: the calendar, had it been asked for, would have been by now.
  await songs;
  await expect(page.locator(".recent-panel .track-open").first()).toBeVisible();
  await settle(page);
  expect(listings).toBe(0);
  await expect(page.getByRole("button", { name: /^Concerts$/ })).toHaveCount(0);
});

test("Listen takes each song's color from under the show on air to the last key", async ({
  page,
  isMobile,
}) => {
  let color = "#c82828";
  let held = null; // a promise, to keep the next cover waiting
  const cors = { "access-control-allow-origin": "*" };
  await page.route(/playlist\/json\/\d{4}/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: cors,
      body: JSON.stringify([
        {
          song: `Song ${color}`,
          artist: "Artist",
          album: "",
          image: `https://art.example/${color.slice(1)}.svg`,
          timeslice: eastern(Date.now() - 30000),
        },
      ]),
    }),
  );
  await page.route(/art\.example/, async (route) => {
    const fill = route
      .request()
      .url()
      .match(/(\w{6})\.svg/)[1];
    await held;
    await route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      headers: cors,
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#${fill}"/></svg>`,
    });
  });
  const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const rgbOf = (hex) => `rgb(${channels(hex).join(", ")})`;
  const colorOf = (cover) => rgbOf(artField(channels(cover)).light);
  const painted = (selector) =>
    page.locator(selector).evaluate((el) => getComputedStyle(el).backgroundColor);
  const stage = () => painted(".now-stage");
  // Listen live turns the two round: it is the ink, and its words the stage.
  const key = async () => [await painted(".hero-play"), await inkOf(".hero-play")];
  const keyOf = (cover) => [
    rgbOf(recordVars(themeTints(channels(cover)))["--ink-light"]),
    colorOf(cover),
  ];
  // The song and the artist are in that color too, a dark one, and on phones
  // the show and the stations.
  const words = [".now-info h2", ".now-artist"];
  if (isMobile) words.push(".on-air-show", '.now-stage .choices [aria-pressed="true"]');
  const inkOf = (selector) => page.locator(selector).evaluate((el) => getComputedStyle(el).color);
  const inks = () => Promise.all(words.map(inkOf));
  const inksOf = (cover) =>
    words.map(() => rgbOf(recordVars(themeTints(channels(cover)))["--ink-light"]));
  const plainPage = async () => expect(await painted("html")).toBe("rgb(245, 245, 243)");

  await page.goto("/#/listen");
  await expect(page.locator(".now-info h2")).toHaveText("Song #c82828");
  await expect.poll(stage).toBe(colorOf("#c82828"));
  await expect.poll(key).toEqual(keyOf("#c82828"));
  await expect.poll(inks).toEqual(inksOf("#c82828"));
  await plainPage();
  // The song's name, artist and keys are on it; the show on air and the
  // playlist aren't.
  const around = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector)?.getBoundingClientRect();
    const color = box(".now-stage");
    const on = (selector) => {
      const r = box(selector);
      return r.top >= color.top && r.bottom <= color.bottom + 0.5;
    };
    return {
      on: [".now-art", ".now-info", ".now-controls"].filter((s) => !on(s)),
      above: [".on-air"].filter((s) => box(s).bottom > color.top + 1),
      below: document.querySelector(".now-stage").contains(document.querySelector(".live-lists")),
    };
  });
  expect(around).toEqual({ on: [], above: [], below: false });
  // A new song (as pressing play asks for one). Until its cover has arrived
  // the last song's color stays, rather than going plain between.
  let arrive;
  held = new Promise((resolve) => (arrive = resolve));
  color = "#1e5ac8";
  await page.evaluate(() => window.dispatchEvent(new Event("wxpn:refresh-playlist")));
  await expect(page.locator(".now-info h2")).toHaveText("Song #1e5ac8");
  await settle(page);
  expect(await stage()).toBe(colorOf("#c82828"));
  arrive();
  await expect.poll(stage).toBe(colorOf("#1e5ac8"));
  await expect.poll(key).toEqual(keyOf("#1e5ac8"));
  await expect.poll(inks).toEqual(inksOf("#1e5ac8"));
  await plainPage();
  // The sleep timer's sheet opens from the color, but is the station's own.
  await page.locator(".hero-play").click();
  expect(await inkOf("#sleep-menu")).toBe("rgb(17, 17, 17)");
});

test("on phones the top of Listen is thin layers, and the stations stay put by the artwork", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones: a wide screen has no header");
  await page.goto("/");
  await asIphone(page);
  await expect(page.locator(".now-stage")).toBeVisible();
  const [header, show, color] = await page.evaluate(() =>
    [
      // The show lends the header its color (styles/now-playing.css).
      [".topbar", ".on-air", "::before"],
      [".on-air", ".on-air"],
      [".now-stage", ".now-stage"],
    ].map(([layer, painter, part]) => {
      const { top, bottom } = document.querySelector(layer).getBoundingClientRect();
      const tone = getComputedStyle(document.querySelector(painter), part).backgroundColor;
      return { top, bottom, tone };
    }),
  );
  // Each starts where the one above it ends, with no blank page between.
  expect(show.top).toBeCloseTo(header.bottom, 0);
  expect(color.top).toBeCloseTo(show.bottom, 0);
  expect(new Set([header, show, color].map((layer) => layer.tone)).size).toBe(3);
  // Under the 47px status bar, 44px of header and the show.
  expect(color.top).toBeLessThanOrEqual(47 + 44 + 56);
  // A station with no schedule says what it is where the show was, so the
  // stations don't jump under the finger, and the one pressed keeps the focus.
  const xpn2 = page.getByRole("button", { name: "XPN2", exact: true });
  const { y, height } = await xpn2.boundingBox();
  expect(y).toBeCloseTo(color.top, 0);
  expect((await page.locator(".now-art").boundingBox()).y - y - height).toBeLessThan(12);
  await xpn2.click();
  await expect(page.locator(".on-air")).toContainText("XPoNential Radio");
  expect((await xpn2.boundingBox()).y).toBeCloseTo(y, 0);
  await expect(xpn2).toBeFocused();
});

test("on phones the album's color goes on behind the tabs, until the page comes up there", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones: a wide screen has no tab bar");
  await page.goto("/");
  await asIphone(page);
  await settle(page);
  const shown = (selector) =>
    page.locator(selector).evaluate((el) => +getComputedStyle(el).opacity);
  await expect.poll(() => shown(".now-under")).toBe(1);
  await expect.poll(() => shown(".foot-scrim i >> nth=0")).toBe(0);
  // The song sits close between its cover and its keys, and the page under that
  // color starts just behind the tabs.
  const { y: keys } = await page.locator(".hero-play").boundingBox();
  const { y: song } = await page.locator(".now-info").boundingBox();
  expect(song - (await bottomOf(page.locator(".now-art")))).toBeLessThan(24);
  expect(keys - (await bottomOf(page.locator(".now-info")))).toBeLessThan(24);
  const tabs = await page.locator(".mobile-nav").boundingBox();
  const end = await bottomOf(page.locator(".now-stage"));
  expect(end).toBeGreaterThan(tabs.y);
  expect(end).toBeLessThan(tabs.y + tabs.height);
  await page.evaluate(() => window.scrollBy(0, 200));
  await expect.poll(() => shown(".foot-scrim i >> nth=0")).toBe(1);
  await expect.poll(() => shown(".now-under")).toBe(0);
});

test("on phones the mini player is a card over the tabs, with the song's heart", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones: a wide screen has a bar");
  await page.goto("/#/settings");
  await asIphone(page);
  const card = page.getByRole("contentinfo", { name: "Radio player" });
  const heart = card.getByRole("button", { name: `Save ${SONGS[0][0]}` });
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  // After the song: where it plays, its heart, and play last, each a full target
  // of its own.
  let end = 0;
  for (const key of [".player-track", ".player-now .player-cast", ".saved", ".player-play"]) {
    const box = await card.locator(key).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(end - 0.5);
    expect(box.width).toBeGreaterThanOrEqual(44);
    end = box.x + box.width;
  }
  // The page goes out of focus under both.
  const depth = (selector) => page.locator(selector).evaluate((el) => +getComputedStyle(el).zIndex);
  expect(await depth(".player-bar")).toBeGreaterThan(await depth(".mobile-nav"));
  expect(await depth(".mobile-nav")).toBeGreaterThan(await depth(".foot-scrim"));
  expect(await depth(".mobile-nav")).toBeGreaterThan(await depth(".player-glow"));
});

test("on phones the mini player opens full size, with the way to Listen", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones: a wide screen has a bar");
  await page.goto("/#/shows");
  const bar = page.getByRole("contentinfo", { name: "Radio player" });
  await bar.locator(".player-track").click();
  const full = page.getByRole("dialog", { name: "Player" });
  await expect(full.getByRole("heading", { name: SONGS[0][0] })).toBeVisible();
  // Live: nothing to seek or skip.
  await expect(full.getByRole("slider")).toHaveCount(0);
  await full.getByRole("button", { name: "Close the player" }).click();
  await expect(full).toHaveCount(0);
  await bar.locator(".player-track").click();
  await full.getByRole("button", { name: "Recently played, on Listen live" }).click();
  await expect(full).toHaveCount(0);
  await expect(page).toHaveURL(/#\/listen$/);
});

// Back on the page the full player was opened over, with nothing left of it.
const playerClosed = async (page) => {
  await expect(page.getByRole("dialog", { name: "Player" })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Boolean(history.state?.player))).toBe(false);
};

test("Back closes the full player, and a page opened from it is in front", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones: a wide screen has a bar");
  await page.goto("/#/listen");
  await page.getByRole("button", { name: "Shows", exact: true }).last().click();
  await expect(page).toHaveURL(/#\/shows$/);
  const track = page.locator(".player-track");
  const full = page.getByRole("dialog", { name: "Player" });
  await track.click();
  await expect(full).toBeVisible();
  await page.goBack();
  await playerClosed(page);
  await expect(page).toHaveURL(/#\/shows$/);
  // Its own key leaves nothing behind for Back to stop at.
  await track.click();
  await full.getByRole("button", { name: "Close the player" }).click();
  await playerClosed(page);
  // A notice's key leads to the page it says; Back returns to the one before.
  await track.click();
  await full.getByRole("button", { name: /^Save / }).click();
  await full.getByRole("button", { name: "View" }).click();
  await playerClosed(page);
  await expect(page).not.toHaveURL(/#\/shows$/);
  await page.goBack();
  await expect(page).toHaveURL(/#\/shows$/);
  await playerClosed(page);
  await page.goBack();
  await expect(page).toHaveURL(/#\/listen$/);
  // A link from outside the app, too.
  await page.evaluate(() => (location.hash = "#/shows"));
  await track.click();
  await expect(full).toBeVisible();
  await page.evaluate(() => (location.hash = "#/settings"));
  await playerClosed(page);
});

test("the alarm rings over whatever is open, until its own keys end it", async ({
  page,
  isMobile,
}) => {
  await page.clock.install({ time: new Date("2026-10-23T06:59:00-04:00") });
  await page.goto("/#/settings");
  await page.getByRole("switch", { name: "Radio alarm" }).click();
  if (isMobile) await page.locator(".player-track").click();
  else await page.evaluate(() => (location.hash = "#/shows/show/worldcafe"));
  const under = page.getByRole("dialog", { name: isMobile ? "Player" : "World Cafe" });
  await expect(under).toBeVisible();
  await page.clock.runFor(75000);
  const ring = page.getByRole("dialog", { name: "Radio alarm" });
  await expect(ring).toContainText("7:00");
  await expect(ring).toContainText("WXPN Morning Show");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(ring).toBeVisible();
  await ring.getByRole("button", { name: /^Snooze/ }).click();
  await expect(ring).toHaveCount(0);
  await expect(under).toBeVisible();
  // Again, once the snooze is over.
  await page.clock.runFor("10:30");
  await expect(ring).toBeVisible();
  await ring.getByRole("button", { name: "Stop" }).click();
  await expect(ring).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pause WXPN" })).toHaveCount(0);
});

test("a notice on the full player leaves its play key clear", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones: a wide screen has a bar");
  await page.goto("/#/shows");
  await page.locator(".player-track").click();
  const full = page.getByRole("dialog", { name: "Player" });
  await full.getByRole("button", { name: /^Save / }).click();
  const notice = full.locator(".toast");
  await expect(notice).toBeVisible();
  const { y, height } = await notice.boundingBox();
  expect(y + height).toBeLessThan((await full.locator(".hero-play").boundingBox()).y);
  // And the way out, over it.
  const out = await full.getByRole("button", { name: "Close the player" }).boundingBox();
  expect(y).toBeGreaterThanOrEqual(out.y + out.height);
});

test("the full player on its side scrolls to its last row in very large text", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones: a wide screen has a bar");
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto("/#/shows");
  await page.locator(".player-track").click();
  await page.addStyleTag({ content: ":root { font-size: 300% !important }" });
  const full = page.getByRole("dialog", { name: "Player" });
  const last = full.getByRole("button", { name: "Recently played, on Listen live" });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  // The song's name never runs into the row over it.
  await full.locator(".full-foot").evaluate((foot) => foot.scrollTo(0, 0));
  const head = await full.locator(".full-head").boundingBox();
  const foot = await full.locator(".full-foot").boundingBox();
  expect(foot.y).toBeGreaterThanOrEqual(head.y + head.height - 1);
});

test("an episode closed in the full player gives way to the station in place", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones: a wide screen has a bar");
  await page.route(/xpn\.org\/program\/sleepy-hollow\//, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      headers: { "access-control-allow-origin": "*" },
      body: '<div data-track-url="https://media.xpn.org/archive/20261004060000_sh.mp3" data-track-title="Sleepy Hollow - 10.04.2026" data-track-guid="sh-1004"></div>',
    }),
  );
  await page.goto("/#/shows");
  await page.getByLabel("Browse shows").getByRole("button", { name: "Archive" }).click();
  await page.getByRole("button", { name: /^Play Sleepy Hollow, / }).click();
  await page.locator(".player-track").click();
  const full = page.getByRole("dialog", { name: "Player" });
  await expect(full.getByText("From the archive")).toBeVisible();
  await settle(page, full);
  await full.evaluate((el) => (window.wasFull = el));
  await full.getByRole("button", { name: /^More for / }).click();
  await page.getByRole("button", { name: "Close it and go back to live" }).click();
  await expect(full.getByRole("button", { name: "Recently played, on Listen live" })).toBeVisible();
  // The same player, where it was, not another one rising.
  expect(await full.evaluate((el) => el === window.wasFull && !el.style.translate)).toBe(true);
  expect(await full.evaluate((el) => el.contains(document.activeElement))).toBe(true);
});

test("the full player closed on its way up slides back down", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones: a wide screen has a bar");
  await page.goto("/#/shows");
  await page.locator(".player-track").waitFor();
  const [caught, next] = await page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    const top = () => document.querySelector(".full-player")?.getBoundingClientRect().top;
    document.querySelector(".player-track").click();
    while (!(top() < innerHeight * 0.5)) await frame();
    const at = top();
    document.querySelector("[aria-label='Close the player']").click();
    for (let i = 0; i < 4; i++) await frame();
    return [at, top()];
  });
  expect(next).toBeGreaterThan(caught);
  await playerClosed(page);
});

test("where it plays is chosen from a sheet, which leads to the system's own list", async ({
  page,
  isMobile,
}) => {
  await page.addInitScript(() => {
    window.pickers = 0;
    HTMLMediaElement.prototype.webkitShowPlaybackTargetPicker = () => window.pickers++;
  });
  await page.goto("/#/settings");
  await page.locator("main").getByRole("button", { name: "Play on another device" }).click();
  // On a laptop, the list straight away.
  if (isMobile) {
    const sheet = page.getByRole("dialog", { name: "Connect" });
    await expect(sheet.getByText("Ready to play")).toBeVisible();
    await sheet.getByRole("button", { name: "AirPlay & Bluetooth" }).click();
  }
  expect(await page.evaluate(() => window.pickers)).toBe(1);
});

test("the Android app lists the Cast devices around itself", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones");
  const sent = await inPhoneApp(
    page,
    { androidBridge: {} },
    { Cast: ["findRoutes", "stopRoutes", "selectRoute", "disconnect", "load"] },
  );
  const phone = (event, data) =>
    page.evaluate(([event, data]) => window.listeners[event](data), [event, data]);
  const open = page.locator("main").getByRole("button", { name: "Play on another device" });
  const sheet = page.getByRole("dialog", { name: "Connect" });
  await open.click();
  await expect(sheet.getByText(/^Looking for Cast speakers/)).toBeVisible();
  await page.waitForFunction(() => window.listeners.routes);
  await phone("routes", { routes: [{ id: "k", name: "Kitchen", tv: false }] });
  await sheet.getByRole("button", { name: "Kitchen" }).click();
  await expect(sheet).toHaveCount(0);
  await phone("session", { connected: true, resumed: false, device: "Kitchen" });
  await open.click();
  await expect(sheet.locator(".output-now")).toContainText("Kitchen");
  await sheet.getByRole("button", { name: "This phone" }).click();
  expect(await sent()).toContainEqual(["Cast", { id: "k" }]);
});

test("on phones the end of Listen is close to the mini player, and clear of the fade", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones: a wide screen has no fade");
  await routeListings(page);
  // Short enough for the big controls to scroll away, with this few songs.
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");
  const row = page.getByRole("region", { name: "Read" }).locator(".shelf-row");
  // A long headline out of sight makes the row no taller than three lines.
  const lines = await row
    .locator("strong")
    .last()
    .evaluate((headline) => {
      headline.textContent = "Philly artists make numerous year-end lists ".repeat(5);
      return headline.clientHeight / parseFloat(getComputedStyle(headline).lineHeight);
    });
  expect(Math.round(lines)).toBe(3);
  // How far over the mini player's top the row ends, and the page starts to
  // go out of focus.
  const card = page.getByRole("contentinfo", { name: "Radio player" });
  const over = async () => {
    const { y } = await card.boundingBox();
    const fade = await page
      .locator(".foot-scrim.of-app")
      .evaluate((scrim) => window.innerHeight - scrim.offsetHeight);
    return { row: Math.round(y - (await bottomOf(row))), fade: Math.round(y - fade) };
  };
  const overAtTheEnd = async () => {
    // Again as the player comes in, which makes the page longer.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    return over();
  };
  await expect.poll(overAtTheEnd).toEqual({ row: 16, fade: -52 });
  await page.evaluate(() => window.scrollBy(0, -100));
  await expect.poll(over).toEqual({ row: -84, fade: 22 });
  // No farther up than there is more to come.
  await page.evaluate(() => window.scrollBy(0, 70));
  await expect.poll(over).toEqual({ row: -14, fade: -22 });
});

test("the player is glass, and solid for those who ask for more contrast", async ({ page }) => {
  await page.goto("/#/concerts");
  const pane = () =>
    page.locator(".player-bar").evaluate((el) => {
      const { backdropFilter, backgroundColor } = getComputedStyle(el);
      return { blurred: backdropFilter !== "none", clear: /\/ 0\.|rgba/.test(backgroundColor) };
    });
  await expect.poll(pane).toEqual({ blurred: true, clear: true });
  await page.emulateMedia({ contrast: "more" });
  await expect.poll(pane).toEqual({ blurred: false, clear: false });
});

test("Favorites changes in place, without leaving the tab", async ({ page }) => {
  await page.goto("/#/listen");
  const main = page.locator("main");
  await main
    .getByRole("button", { name: `Save ${SONGS[1][0]}` })
    .first()
    .click();
  await page.evaluate(() => {
    location.hash = "#/favorites";
  });
  const favorites = page.getByRole("region", { name: "Favorites" });
  const row = favorites.locator(".track-row", { hasText: SONGS[1][0] });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: `Save ${SONGS[1][0]}` }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible();
});

test("a song hearted in Recently played is in Favorites at once, after a visit there", async ({
  page,
}) => {
  await page.goto("/#/listen");
  const nav = page.getByRole("navigation").first();
  const tab = (name) =>
    nav.getByRole("link", { name }).or(nav.getByRole("button", { name })).first();
  const recent = page.locator(".recent-panel");
  await expect(recent.getByText(SONGS[1][0])).toBeVisible();
  // Favorites seen once, so it is kept behind the other tabs.
  await tab("Favorites").click();
  await tab(/Listen/).click();
  await recent.getByRole("button", { name: `Save ${SONGS[1][0]}` }).click();
  await tab("Favorites").click();
  await expect(
    page.getByRole("region", { name: "Favorites" }).locator(".track-row", { hasText: SONGS[1][0] }),
  ).toBeVisible();
});

test("Favorites shows every saved song, and comes back where it was", async ({ page, context }) => {
  // Forty saved songs, more than a wide window shows side by side.
  await context.addInitScript(() => {
    const songs = {};
    for (let i = 1; i <= 40; i++) {
      const id = `artist-${i}--song-${i}`;
      songs[id] = { id, title: `Song ${i}`, artist: `Artist ${i}`, savedAt: 1000 + i };
    }
    localStorage.setItem("xpn.favorites.v1", JSON.stringify({ songs }));
  });
  await page.goto("/#/favorites");
  const nav = page.getByRole("navigation");
  const tab = (name) => nav.getByRole("button", { name, exact: true });
  const rows = page.getByRole("region", { name: "Favorites" }).locator(".saved-songs > .track-row");
  await expect(rows).toHaveCount(40);
  // Near the end of the list, where the place may not exist yet as the
  // screen comes back. Not the very end: the page's last few pixels can
  // settle differently from one browser to another.
  await rows.nth(36).scrollIntoViewIfNeeded();
  const place = await page.evaluate(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight - window.innerHeight - 40 });
    return Math.round(window.scrollY);
  });
  expect(place).toBeGreaterThan(0);
  const marker = rows.nth(36);
  const before = (await marker.boundingBox()).y;
  await tab("Shows").click();
  await tab("Favorites").click();
  await expect(rows).toHaveCount(40);
  // The listener sees the same songs where they were. Within a few pixels:
  // something above can settle a moment after the screen returns, and the
  // browser's scroll anchoring then moves the page by that much to keep the
  // same content in view, which is the point.
  const TOLERANCE = 8;
  await expect
    .poll(async () => Math.abs((await marker.boundingBox()).y - before))
    .toBeLessThanOrEqual(TOLERANCE);
  await expect
    .poll(() => page.evaluate(() => Math.round(window.scrollY)))
    .toBeGreaterThanOrEqual(place - TOLERANCE);
  expect(await page.evaluate(() => Math.round(window.scrollY))).toBeLessThanOrEqual(
    place + TOLERANCE,
  );
});

test("Listen's song has the whole width, and its keys fit one row on a narrow stage", async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const controls = page.locator(".now-controls");
  await expect(controls.getByRole("button", { name: /^Save / })).toBeVisible();
  await expect(controls.getByRole("button", { name: /^More for / })).toBeVisible();
  // Nothing in the row spills past it, Listen live's longest words are whole,
  // and the title has the row to itself. (On a desktop, the scrollbar would take
  // room no phone gives up.) An iPad mini on its side has the smallest stage
  // beside the playlist.
  for (const [width, height] of [...(isMobile ? [[320, 780]] : []), [360, 780], [1133, 744]]) {
    await page.setViewportSize({ width, height });
    const fits = await page.evaluate(() => {
      const row = document.querySelector(".now-controls").getBoundingClientRect();
      const keys = [...document.querySelectorAll(".now-controls button")];
      const label = document.querySelector(".hero-play .record-words");
      label.textContent = "Tuning in…";
      const words = document.createRange();
      words.selectNodeContents(label);
      const title = document.querySelector(".now-info h2").getBoundingClientRect();
      const art = document.querySelector(".now-art").getBoundingClientRect();
      // On a phone the last key's glyph ends with the row, and its target 12px on.
      const end = row.right + (innerWidth < 1001 ? 12.5 : 0.5);
      return {
        inRow: keys.every((k) => k.getBoundingClientRect().right <= end),
        oneRow: new Set(keys.map((k) => Math.round(k.getBoundingClientRect().top))).size === 1,
        wholeLabel: words.getBoundingClientRect().width <= label.getBoundingClientRect().width,
        titleWidth: title.width >= art.width - 1,
      };
    });
    expect(fits, `at ${width}px`).toEqual({
      inRow: true,
      oneRow: true,
      wholeLabel: true,
      titleWidth: true,
    });
  }
});

test("Listen live is in view at launch, however long the song's and the hosts' names", async ({
  page,
}) => {
  // During The Folk Show, whose three hosts take two lines on a small phone.
  const now = Date.parse("2026-12-27T20:00:00-05:00");
  await page.clock.setFixedTime(now);
  let title;
  await page.route(/playlist\/json\/\d{4}-\d\d-\d\d\.json/, (route) =>
    json(route, [
      {
        song: title,
        artist: "Nathaniel Rateliff & The Night Sweats",
        album: "Tearing at the Seams",
        timeslice: eastern(now - 60000),
      },
    ]),
  );
  // An iPhone 14, a small Android phone, a 13 mini and an iPhone SE, less their
  // safe areas; a foldable, open; and the app beside another on a tablet.
  for (const [width, height] of [
    [390, 763],
    [360, 740],
    [375, 728],
    [375, 647],
    [673, 841],
    [700, 1000],
  ]) {
    await page.setViewportSize({ width, height });
    for (title of ["Motion Sickness", "Like a Gift from God or Whatever"]) {
      await page.goto("/");
      await page.reload();
      const heading = page.locator(".now-info h2");
      await expect(heading).toHaveText(title);
      await page.evaluate(() => document.fonts.ready);
      // The whole of it, not cut off with "…".
      expect(await heading.evaluate((h) => h.scrollHeight - h.clientHeight)).toBeLessThanOrEqual(1);
      // Over the tabs; the foldable and the tablet have none.
      const room = async () =>
        ((await page.locator(".mobile-nav").boundingBox())?.y ?? height) -
        (await bottomOf(page.locator(".hero-play")));
      await expect.poll(room, `${title} at ${width} × ${height}`).toBeGreaterThan(0);
      await expect(page.locator("html")).toHaveAttribute("data-hero-visible", "");
    }
  }
});

test("on a wide window Listen has one play key and no needless scroll, and titles stay put", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "phones: the tab bar names the screens");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator(".recent-panel .track-open").first()).toBeVisible();
  const bar = page.getByRole("contentinfo", { name: "Radio player" });
  await expect(bar).toBeHidden();
  await expect(page.locator(".now-stage").getByRole("slider", { name: "Volume" })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight))
    .toBeLessThanOrEqual(0);
  // Every screen's title is in the same place, and its search at the same end.
  const titles = new Set();
  const searches = new Set();
  for (const [name, screen] of [
    ["Listen live", "listen"],
    ["Shows", "shows"],
    ["Discover", "stories"],
    ["Concerts", "concerts"],
    ["Favorites", "favorites"],
    ["Settings", "settings"],
  ]) {
    await page.evaluate((to) => (location.hash = to), `#/${screen}`);
    const title = page.getByRole("heading", { level: 1, name });
    await expect(title).toBeVisible();
    const { x, y } = await title.boundingBox();
    titles.add(`${x},${y}`);
    if (name === "Shows" || name === "Discover") {
      const box = await page.getByRole("searchbox").boundingBox();
      searches.add(`${box.x},${box.y},${box.width}`);
      await expect(bar).toBeVisible();
    }
  }
  expect([...titles]).toHaveLength(1);
  expect([...searches]).toHaveLength(1);
});

test("on a phone held sideways, nothing is under its camera, on either side", async ({ page }) => {
  await routeListings(page);
  await heldSideways(page);
  for (const screen of [
    "listen",
    "shows",
    "shows/show/worldcafe",
    "stories",
    `stories/story/${STORIES[0].id}`,
    "videos",
    `videos/video/${VIDEOS[0].id}`,
    "concerts",
    "favorites",
    "settings",
  ]) {
    await page.goto(`/#/${screen}`);
    await expect(page.locator("dialog[open]")).toHaveCount(screen.includes("/") ? 1 : 0);
    await settle(page);
    // Every word, picture, field and glyph in front that shows at either end,
    // but for rows that scroll sideways off the screen.
    const covered = await page.evaluate((side) => {
      const front = document.querySelector("dialog[open]") || document.body;
      const scrolls = (el) =>
        el &&
        ((el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === "auto") ||
          scrolls(el.parentElement));
      const range = document.createRange();
      const found = [];
      for (const el of front.querySelectorAll("*")) {
        const words = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
        for (const thing of el.matches("img, input, svg *") ? [el] : words) {
          range.selectNode(thing);
          const box = (thing === el ? el : range).getBoundingClientRect();
          if (!box.width || box.bottom < 0) continue;
          if (box.left > side - 1 && box.right < innerWidth - side + 1) continue;
          if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          if (el.closest(".sr-only") || scrolls(el)) continue;
          const name = thing.data?.trim() || (el.closest("button, a") || el).outerHTML.slice(0, 90);
          found.push(`${name} (${Math.round(box.left)}–${Math.round(box.right)})`);
        }
      }
      return found;
    }, CAMERA);
    expect(covered, screen).toEqual([]);
  }
});

test("on a phone held sideways, Listen and the menu are whole, and concerts go side by side", async ({
  page,
}) => {
  // Two concerts on one day.
  const [first] = EVENTS;
  const events = [first, { ...first, id: 200, title: "Snail Mail" }];
  await routeListings(page);
  await page.route(/wp-json\/tribe\/events/, (route) =>
    json(route, { events, total: 2, total_pages: 1 }),
  );
  await heldSideways(page);
  await page.goto("/");
  await settle(page);
  for (const part of [".brand", ".now-art", ".now-info", ".now-controls"])
    await expect(page.locator(part), part).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => (location.hash = "#/concerts"));
  const rows = page.locator(".concert-row");
  await expect(rows).toHaveCount(2);
  const [a, b] = [await rows.first().boundingBox(), await rows.last().boundingBox()];
  expect(b.y).toBe(a.y);
  expect(b.x).toBeGreaterThan(a.x + a.width - 1);
});

test("a video on a phone held sideways shows its whole picture", async ({ page }) => {
  await routeListings(page);
  await heldSideways(page);
  await page.goto(`/#/videos/video/${VIDEOS[0].id}`);
  const picture = page.locator(".watch-frame");
  await expect(picture).toBeInViewport({ ratio: 1 });
  const { width, height } = await picture.boundingBox();
  expect(width / height).toBeCloseTo(16 / 9, 1);
  expect(height).toBeGreaterThan(300);
});

test("on a phone held sideways, Donate, Settings and every choice in a menu are on the screen", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a phone's");
  await heldSideways(page);
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^Donate to WXPN/ })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Settings" })).toBeInViewport({ ratio: 1 });
  const listen = page.locator(".now-controls");
  await listen.getByRole("button", { name: /^Listen live/ }).click();
  for (const opener of [
    listen.getByRole("button", { name: /^More for / }),
    page.getByRole("button", { name: "Sleep timer" }),
  ]) {
    await opener.click();
    const menu = page.locator(".popover-menu:popover-open");
    await expect(menu).toBeVisible();
    await settle(page);
    const choices = await menu.locator("button, a").all();
    expect(choices.length).toBeGreaterThan(3);
    for (const choice of choices) await expect(choice).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  }
});

test("on a wide screen a menu hangs beside what opened it, whole on the screen", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a laptop's");
  for (const height of [900, 640]) {
    await page.setViewportSize({ width: 1280, height });
    await page.goto("/");
    const listen = page.locator(".now-controls");
    await listen.getByRole("button", { name: /^Listen live/ }).click();
    for (const opener of [
      listen.getByRole("button", { name: /^More for / }),
      page.getByRole("button", { name: "Sleep timer" }),
      page.locator(".recent-panel .track-open").first(),
      page.locator(".recent-panel .track-open").last(),
    ]) {
      await opener.scrollIntoViewIfNeeded();
      await opener.click();
      const menu = page.locator(".popover-menu:popover-open");
      await expect(menu).toBeInViewport({ ratio: 1 });
      await settle(page);
      const [m, o] = [await menu.boundingBox(), await opener.boundingBox()];
      const apart = m.y >= o.y + o.height ? m.y - o.y - o.height : o.y - m.y - m.height;
      expect(apart, `${height}: ${await opener.textContent()}`).toBeCloseTo(8, 0);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    }
  }
});

test("with large text, Listen's three keys go under Listen live together", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".hero-keys").getByRole("button", { name: /^Save / })).toBeVisible();
  await page.addStyleTag({ content: ":root { font-size: 175%; }" });
  const tops = await page
    .locator(".now-controls button")
    .evaluateAll((keys) => keys.map((key) => Math.round(key.getBoundingClientRect().top)));
  const [listen, ...others] = tops;
  expect(new Set(others).size).toBe(1);
  expect(others[0]).toBeGreaterThan(listen);
});

test("with the largest text, no screen is wider than the phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones: there a part that sticks out widens the whole page");
  await routeListings(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.addStyleTag({ content: ":root { font-size: 200%; }" });
  await expect(page.getByRole("region", { name: "Read" })).toBeVisible();
  const names = ["listen", "shows", "stories", "videos", "concerts", "favorites", "settings"];
  for (const name of names) {
    await page.goto(`/#/${name}`);
    await expect(page.getByRole("main")).toHaveAttribute("data-screen", name);
    // The day with the longest name, whatever today is.
    if (name === "shows") await page.getByRole("button", { name: /^Wednesday/ }).click();
    // All loaded, but for the next page's card at the end of a row that slides.
    const loading = page.locator(".skeleton-block:visible:not(.shelf-row:has(> button) *)");
    await expect(loading).toHaveCount(0);
    await settle(page);
    expect(await page.evaluate(() => document.scrollingElement.scrollWidth), name).toBe(320);
  }
});

test("why the stream stopped shows above the tab bar, or the player", async ({
  page,
  isMobile,
}) => {
  await page.route(/\.xpn\.org\/.*(mp3|nopreroll)/, (route) => route.abort());
  await page.goto("/");
  if (isMobile) await asIphone(page);
  await expect(page.locator(".now-info h2")).toHaveText(SONGS[0][0]);
  await settle(page);
  await expect(page.locator("html")).toHaveAttribute("data-hero-visible", "");
  await page.locator(".hero-play").click();
  const line = page.locator(".now-status");
  await expect(line).toHaveText(/Having trouble reaching WXPN/);
  const bar = page.locator(isMobile ? ".mobile-nav" : ".player-bar");
  await expect
    .poll(async () => (await bar.boundingBox()).y - (await bottomOf(line)))
    .toBeGreaterThanOrEqual(0);
});

test("Listen live stays above the tab bar while a live video is on", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones: a wide screen has no tab bar");
  await page.clock.setFixedTime(new Date("2026-10-23T12:20:00-04:00"));
  let show;
  await page.route(/\/updates\.json/, (route) =>
    json(route, {
      updates: [
        {
          id: "free-at-noon",
          kind: "live",
          title: "Free at Noon: Sam & Louise Sullivan",
          text: "Live from The Music Hall at World Stage",
          watch: "https://xpn.org/live",
          show,
          starts: "2026-10-23T12:00:00-04:00",
          ends: "2026-10-23T13:00:00-04:00",
        },
      ],
    }),
  );
  await page.goto("/");
  await asIphone(page);
  // The show's own row on the air carries it, taller for the session's name
  // and Watch; any other video has a card of its own above the show.
  for (const [of, card] of [
    ["freeatnoon", ".on-air"],
    [undefined, ".live-card"],
  ]) {
    show = of;
    await page.reload();
    await expect(page.locator(card).getByRole("button", { name: /^Watch/ })).toBeVisible();
    // The row's new height reaches the artwork's with the next frame.
    const room = async () =>
      (await page.locator(".mobile-nav").boundingBox()).y -
      (await bottomOf(page.locator(".hero-play")));
    await expect.poll(room, card).toBeGreaterThanOrEqual(0);
  }
});

test("nothing around the sleep timer's menu holds it on phones without popovers", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".hero-play").click();
  // There (iOS 16, older Android web views) a stand-in fixes the menu to the
  // window (main.jsx), and a container, transform or filter around it would
  // take the window's place: the menu opened over the artwork.
  const holds = await page.locator("#sleep-menu").evaluate((menu) => {
    const found = [];
    for (let el = menu.parentElement; el; el = el.parentElement) {
      const s = getComputedStyle(el);
      const moved = [s.transform, s.translate, s.scale, s.rotate, s.perspective];
      const drawn = [s.filter, s.backdropFilter, s.contain];
      if (s.containerType !== "normal" || [...moved, ...drawn].some((v) => v && v !== "none")) {
        found.push(el.className || el.localName);
      }
    }
    return found;
  });
  expect(holds).toEqual([]);
});

test("opening the song's menu leaves the page where it is", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-hero-visible", "");
  await page
    .locator(".now-controls")
    .getByRole("button", { name: /^More for / })
    .click();
  await expect(page.getByRole("button", { name: "Share song" })).toBeVisible();
  await settle(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.keyboard.press("Escape");
  await settle(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

// A show's hosts open their sheets; a host's shows open theirs, and Back
// steps back through them.
test("hosts and their shows open each other, and Back returns", async ({ page }) => {
  await page.goto("/#/shows/show/worldcafe");
  const show = page.getByRole("dialog", { name: "World Cafe" });
  await show.getByRole("button", { name: "Raina Douris" }).click();
  const host = page.getByRole("dialog", { name: "Raina Douris" });
  await expect(host).toBeVisible();
  await expect(host.locator(".host-bio p").first()).not.toBeEmpty();
  await host.getByRole("button", { name: /^Conversations from the World Cafe/ }).click();
  await expect(
    page.getByRole("dialog", { name: "Conversations from the World Cafe" }),
  ).toBeVisible();
  await page.goBack();
  await expect(host).toBeVisible();
  await page.goBack();
  await expect(show).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the Hosts view finds a host by a show of theirs", async ({ page }) => {
  await page.goto("/#/shows");
  await page.getByLabel("Browse shows").getByRole("button", { name: "Hosts" }).click();
  await page.getByPlaceholder("Search shows and hosts").fill("echoes");
  await expect(page.locator(".host-card")).toHaveCount(1);
  await page.locator(".host-card").click();
  await expect(page.getByRole("dialog", { name: "John Diliberto" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the Hosts view leads with who is on now, and with no one overnight", async ({ page }) => {
  const hosts = () => page.getByLabel("Browse shows").getByRole("button", { name: "Hosts" });
  await page.clock.setFixedTime(new Date("2026-12-23T08:20:00-05:00"));
  await page.goto("/#/shows");
  await hosts().click();
  const lead = page.getByRole("region", { name: "On now" });
  await expect(lead).toContainText("WXPN Morning Show, until 10am");
  await expect(lead).toContainText("Next: Mike Vasilikos, WXPN Middays");
  await lead.getByRole("button", { name: "Bob Bumbera" }).click();
  await expect(page.getByRole("dialog", { name: "Bob Bumbera" })).toBeVisible();

  await page.clock.setFixedTime(new Date("2026-12-23T03:20:00-05:00"));
  await page.goto("/#/shows");
  await page.reload();
  await hosts().click();
  await expect(page.locator(".host-card").first()).toBeVisible();
  await expect(lead).toHaveCount(0);
});

test("searching the schedule finds a host's shows on every day of the week", async ({ page }) => {
  await page.goto("/#/shows");
  await page.getByRole("searchbox").fill("dan reed");
  // Funky Friday is on Fridays, whatever day it is now.
  await expect(page.locator(".schedule-row", { hasText: "Funky Friday" }).first()).toBeVisible();
  await expect(page.getByRole("group", { name: "Schedule day" })).toBeHidden();
  await page.getByRole("searchbox").fill("");
  await expect(page.getByRole("group", { name: "Schedule day" })).toBeVisible();
});

test("with no share sheet or clipboard, a show's link opens to copy by hand", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto("/#/shows/show/funky");
  await page.getByRole("button", { name: /^Share / }).click();
  const sheet = page.getByRole("dialog", { name: /^Share / });
  await expect(sheet.getByRole("textbox", { name: "Text to share" })).toHaveValue(
    /on WXPN\nhttps:/,
  );
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(1);
});

test("a linked video that can't be read says so and tries again; a saved one plays at once", async ({
  page,
}) => {
  const NEW = "6499999999999";
  const OLD = "6300000000000";
  let working = false;
  await routeListings(page);
  await page.route(/edge\.api\.brightcove\.com.*\/videos\/\d+/, (route) =>
    working ? json(route, { ...VIDEOS[0], id: NEW, name: "Dawes - Live" }) : route.abort(),
  );
  await page.addInitScript((id) => {
    const video = { id, name: "Big Thief on World Cafe", artist: "Big Thief", savedAt: 1 };
    localStorage.setItem("xpn.favorites.v1", JSON.stringify({ videos: { [id]: video } }));
  }, OLD);

  await page.goto(`/#/videos/video/${NEW}`);
  const linked = page.getByRole("dialog", { name: "Video" });
  await expect(linked.getByText("This video can’t be played right now.")).toBeVisible();
  working = true;
  await linked.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Dawes - Live" })).toBeVisible();
  await expect(page.locator(".watch-frame iframe")).toHaveCount(1);

  working = false;
  await page.goto(`/#/favorites/video/${OLD}`);
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Big Thief on World Cafe" })).toBeVisible();
  await expect(page.locator(".watch-frame iframe")).toHaveCount(1);
});

test("a video opened with no connection says so, and starts once it's back", async ({
  page,
  context,
}) => {
  await routeListings(page);
  // Brightcove's player never arrives, until the test drops the request.
  let asked = 0;
  let drop;
  await page.route(/players\.brightcove\.net\/.*index\.min\.js/, (route) => {
    asked++;
    drop = () => route.abort();
  });
  await page.goto(`/#/videos/video/${VIDEOS[0].id}`);
  const watch = page.locator(".watch-page");
  const frame = watch.locator("iframe");
  const message = watch.getByText("You’re offline.");
  await expect(frame).toHaveAttribute("src", new RegExp(`video-player.*${VIDEOS[0].id}`));
  await expect.poll(() => asked).toBe(1);

  await context.setOffline(true);
  await expect(frame).toHaveCount(1); // the one that had begun stays
  await watch.locator(".video-card").first().click();
  await expect(message).toBeVisible();
  await expect(frame).toHaveCount(0);

  await context.setOffline(false);
  await expect(frame).toHaveAttribute("src", new RegExp(`video-player.*${VIDEOS[1].id}`));
  await expect(message).toBeHidden();

  // Lost while the player loads: it waits again, and the app's own frame
  // isn't blamed for it (Brightcove's page would take its place).
  await expect.poll(() => asked).toBe(2);
  await context.setOffline(true);
  await drop();
  await expect(message).toBeVisible();
  await context.setOffline(false);
  await expect(frame).toHaveAttribute("src", new RegExp(`video-player.*${VIDEOS[1].id}`));
});

test("a picture that can't load is the station's, and so is the next one", async ({ page }) => {
  await page.goto("/#/shows");
  const picture = page.locator("main img:visible").first();
  await expect(picture).toBeVisible();
  // One element shows song after song: a second broken picture falls back too.
  for (const name of ["one", "two"]) {
    await picture.evaluate((img, src) => (img.src = src), `/missing-${name}.jpg`);
    await expect(picture).toHaveAttribute("src", /station-art/);
  }
});

test("removing a favorite by keyboard keeps focus in the list", async ({ page }) => {
  await page.goto("/#/listen");
  const main = page.locator("main");
  for (const [song] of [SONGS[1], SONGS[2]]) {
    await main
      .getByRole("button", { name: `Save ${song}` })
      .first()
      .click();
  }
  await page.evaluate(() => {
    location.hash = "#/favorites";
  });
  const favorites = page.getByRole("region", { name: "Favorites" });
  const heart = (song) =>
    favorites
      .locator(".track-row", { hasText: song })
      .getByRole("button", { name: `Save ${song}` });
  await heart(SONGS[2][0]).focus();
  await page.keyboard.press("Enter");
  await expect(heart(SONGS[2][0])).toHaveCount(0);
  await expect(heart(SONGS[1][0])).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
});

test("without the dialog API, a show still opens instead of the app failing", async ({ page }) => {
  await page.addInitScript(() => {
    delete HTMLDialogElement.prototype.showModal;
  });
  await page.goto("/#/shows/show/funky");
  await expect(page.getByRole("heading", { name: "Funky Friday" }).first()).toBeVisible();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
});

test("today's schedule opens at the show on now, with what is over folded away", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-20T15:02:00-04:00"));
  await page.goto("/#/shows");
  const rows = page.locator(".schedule-row");
  await expect(rows.first()).toContainText("On now");
  await expect(rows.first()).toContainText("World Cafe");
  await page.getByRole("button", { name: "Earlier today" }).click();
  await expect(rows.first()).toContainText("Echoes");
  await expect(page.locator(".schedule-row", { hasText: "On now" })).toHaveCount(1);
});

test("a saved episode's heart takes its show's color", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "xpn.favorites.v1",
      JSON.stringify({
        episodes: {
          e1: { id: "e1", show: "funky", showName: "Funky Friday", title: "Friday", savedAt: 1 },
        },
      }),
    ),
  );
  await page.goto("/#/favorites");
  await page.getByLabel("Favorites category").getByRole("button", { name: "Shows" }).click();
  await expect(page.locator(".archive-row button.saved")).toHaveAttribute("data-tinted", "");
});

test("the tab shown is marked by its glyph's size as well as its color", async ({ page }) => {
  await page.goto("/#/shows");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const look = (name) =>
    nav
      .getByRole("button", { name })
      .locator("svg")
      .evaluate((svg) => {
        const { color } = getComputedStyle(svg);
        return { color, wide: svg.getBoundingClientRect().width };
      });
  await expect.poll(async () => (await look("Shows")).color).toBe("rgb(151, 47, 7)");
  const [shown, resting] = [await look("Shows"), await look("Concerts")];
  expect(resting.color).not.toBe(shown.color);
  await expect.poll(async () => (await look("Shows")).wide / resting.wide).toBeGreaterThan(1.1);
});

test("the dust behind the cover drifts only while the station plays, and not with reduced motion", async ({
  page,
}) => {
  await page.goto("/#/listen");
  const place = () =>
    page
      .locator(".now-stage > .dust")
      .evaluate((el) =>
        ["::before", "::after"].map((layer) => getComputedStyle(el, layer).transform).join(),
      );
  const moves = async () => {
    const before = await place();
    await page.waitForTimeout(250);
    return (await place()) !== before;
  };
  await expect(page.locator(".now-stage > .dust")).toBeAttached();
  expect(await moves()).toBe(false);
  await page.locator(".hero-play").click();
  await expect.poll(moves).toBe(true);
  await page.locator(".hero-play").click();
  await expect.poll(moves).toBe(false);
  // It rests where it stopped, rather than jumping back.
  expect(await place()).not.toContain("matrix(1, 0, 0, 1, 0, 0)");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".hero-play").click();
  await expect(page.locator(".now-card")).toHaveAttribute("data-playing", "true");
  expect(await moves()).toBe(false);
});

test("the full player's Listen link consumes just its own entry on Android", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "the full player is a phone sheet");
  await page.goto("/#/shows");
  // Model Android's delayed View Transition without starting a native
  // bridge for the rest of the app.
  await page.evaluate(() => {
    window.Capacitor.getPlatform = () => "android";
  });
  const track = page.locator(".player-track");
  const full = page.getByRole("dialog", { name: "Player" });
  await track.click();
  await full.getByRole("button", { name: "Recently played, on Listen live" }).click();
  await expect(page).toHaveURL(/#\/listen$/);
  await playerClosed(page);
  await page.goBack();
  await expect(page).toHaveURL(/#\/shows$/);
});

test("a retired show still opens its saved episode, and a bad show link closes cleanly", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const episode = {
      id: "retired-ep",
      show: "retired-show",
      showName: "Retired show",
      title: "Saved broadcast",
      date: "2026-10-02T22:00:00-04:00",
      savedAt: 1,
    };
    localStorage.setItem(
      "xpn.favorites.v1",
      JSON.stringify({ episodes: { "retired-ep": episode } }),
    );
  });
  await page.goto("/#/favorites/show/retired-show/episode/retired-ep");
  await expect(page.getByRole("dialog", { name: "Retired show" })).toContainText("Saved broadcast");
  await page.goto("/#/shows/show/constructor");
  const sheet = page.getByRole("dialog", { name: "Show unavailable" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(/#\/shows$/);
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
});

test("a malformed station response keeps cached configuration and a live link can retry", async ({
  page,
}) => {
  const lastGood = {
    updates: [{ id: "banner", kind: "banner", text: "A saved station notice" }],
    config: { off: ["concerts"] },
  };
  await page.addInitScript((cached) => {
    localStorage.setItem("xpn.updates.cache", JSON.stringify(cached));
    localStorage.setItem("xpn.remote-config", JSON.stringify(cached.config));
  }, lastGood);
  let valid = false;
  await page.route(/\/updates\.json/, (route) =>
    json(route, valid ? { updates: [], config: {} } : { error: "try later" }),
  );
  await page.goto("/#/listen/live");
  const sheet = page.getByRole("dialog", { name: "Live video" });
  await expect(sheet).toContainText("Couldn’t check for a live video.");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xpn.updates.cache")))).toEqual(
    lastGood,
  );
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("xpn.remote-config")).off),
  ).toEqual(["concerts"]);
  valid = true;
  await sheet.getByRole("button", { name: "Try again" }).click();
  await expect(page).toHaveURL(/#\/listen$/);
  await expect(sheet).toHaveCount(0);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("xpn.remote-config")).off),
  ).toEqual([]);
});

test("YouTube Watch uses the native player on iPhone and returns to the saved video's page", async ({
  page,
}) => {
  const id = "yt:abcdefghijk";
  await page.addInitScript((id) => {
    const video = {
      id,
      name: "Sample concert video",
      detail: "Sample concert video",
      provider: "youtube",
      channel: "worldcafe",
      youtubeId: "abcdefghijk",
      tags: ["worldcafe"],
      savedAt: 1,
    };
    localStorage.setItem("xpn.favorites.v1", JSON.stringify({ videos: { [id]: video } }));
  }, id);
  const sent = await inPhoneApp(
    page,
    { webkit: { messageHandlers: { bridge: {} } } },
    { YouTubePlayer: "open" },
  );
  await page.goto(`/#/favorites/video/${encodeURIComponent(id)}`);
  await expect(page.getByRole("heading", { name: "Sample concert video" })).toBeVisible();
  const frame = page.locator(".watch-frame");
  await expect(frame.locator("iframe")).toHaveCount(0);
  await frame.getByRole("button", { name: "Play Sample concert video on YouTube" }).click();
  await expect
    .poll(sent)
    .toContainEqual([
      "YouTubePlayer",
      expect.objectContaining({ videoId: "abcdefghijk", sessionId: expect.any(String) }),
    ]);
  await expect(page.getByRole("heading", { name: "Sample concert video" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open in YouTube" })).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=abcdefghijk",
  );
  await page.getByRole("button", { name: "Close video" }).click();
  await expect(page.locator(".watch-page")).toHaveCount(0);
});

test("YouTube Watch uses a visible official player on web, never Brightcove or a missing entry", async ({
  page,
}) => {
  const id = "yt:abcdefghijk";
  await page.addInitScript((id) => {
    const video = {
      id,
      name: "Sample concert video",
      detail: "Sample concert video",
      provider: "youtube",
      channel: "wxpn",
      tags: [],
      savedAt: 1,
    };
    localStorage.setItem("xpn.favorites.v1", JSON.stringify({ videos: { [id]: video } }));
  }, id);
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({
      body: "<html><body>Silent player fixture</body></html>",
      contentType: "text/html",
    }),
  );
  await page.goto(`/#/favorites/video/${encodeURIComponent(id)}`);
  const frame = page.locator(".watch-frame iframe");
  await expect(frame).toHaveAttribute(
    "src",
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?autoplay=0/,
  );
  expect((await frame.boundingBox()).height).toBeGreaterThanOrEqual(200);
  await page.goto("/#/favorites/video/yt%3Almnopqrstuv");
  await page.reload();
  await expect(page.getByText("This video can’t be played right now.")).toBeVisible();
  await expect(frame).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open in YouTube" })).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=lmnopqrstuv",
  );
});

test("Live YouTube links keep their start time in the web and native players", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-23T12:20:00-04:00"));
  await page.route(/\/updates\.json/, (route) =>
    json(route, {
      updates: [
        {
          id: "video-fixture",
          kind: "live",
          title: "Live fixture",
          watch: "https://www.youtube.com/live/abcdefghijk?t=12s",
          starts: "2026-10-23T12:00:00-04:00",
          ends: "2026-10-23T13:00:00-04:00",
        },
      ],
    }),
  );
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({
      body: "<html><body>Silent player fixture</body></html>",
      contentType: "text/html",
    }),
  );
  await page.goto("/#/listen/live");
  await expect(page.locator(".watch-frame iframe")).toHaveAttribute(
    "src",
    /autoplay=0.*&start=12$/,
  );
  await expect(page.getByRole("link", { name: "Open in YouTube" })).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=abcdefghijk&t=12s",
  );
  const sent = await inPhoneApp(
    page,
    { webkit: { messageHandlers: { bridge: {} } } },
    { YouTubePlayer: "open" },
  );
  await page.goto("/#/listen/live");
  await page.reload();
  await page.getByRole("button", { name: "Play Live fixture on YouTube" }).click();
  await expect
    .poll(sent)
    .toContainEqual([
      "YouTubePlayer",
      expect.objectContaining({
        videoId: "abcdefghijk",
        startSeconds: 12,
        sessionId: expect.any(String),
      }),
    ]);
});

test("station Listen closes the owned native YouTube player before handing audio back", async ({
  page,
}) => {
  const id = "yt:abcdefghijk";
  await page.addInitScript((id) => {
    localStorage.setItem(
      "xpn.favorites.v1",
      JSON.stringify({
        videos: {
          [id]: {
            id,
            name: "Sample concert video",
            detail: "Sample concert video",
            provider: "youtube",
            channel: "worldcafe",
            youtubeId: "abcdefghijk",
            tags: ["worldcafe"],
            savedAt: 1,
          },
        },
      }),
    );
  }, id);
  const sent = await inPhoneApp(
    page,
    { webkit: { messageHandlers: { bridge: {} } } },
    { YouTubePlayer: ["open", "close"], LocalNotifications: [] },
  );
  await page.goto(`/#/favorites/video/${encodeURIComponent(id)}`);
  await page.evaluate(() => {
    window.holdYouTube = true;
  });
  await page.getByRole("button", { name: "Play Sample concert video on YouTube" }).click();
  await expect
    .poll(sent)
    .toContainEqual([
      "open",
      expect.objectContaining({ videoId: "abcdefghijk", sessionId: expect.any(String) }),
    ]);
  const sessionId = (await sent()).find(([method]) => method === "open")[1].sessionId;
  await expect
    .poll(() => page.evaluate(() => Boolean(window.listeners.localNotificationActionPerformed)))
    .toBe(true);
  await page.evaluate(() =>
    window.listeners.localNotificationActionPerformed({
      notification: { extra: { kind: "station-alert", action: "listen", stream: "xpn" } },
    }),
  );
  await expect.poll(sent).toContainEqual(["close", { sessionId }]);
  await expect(page.locator(".watch-page")).toBeVisible();
  await page.evaluate(() => window.resolveDismiss());
  await expect(page.locator(".watch-page")).toHaveCount(0);
});
