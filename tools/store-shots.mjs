// Store screenshots: frames raw app screenshots with a one-line caption, at
// the sizes the App Store and Google Play ask for, plus Play's feature
// graphic and the card a link to the preview shows. Raw shots are
// capture-screens.mjs's "store-", "ipad-" and "play-" ones (the app at store
// sizes, light theme), which the Screens workflow puts on the screens-out
// branch; this only lays them out.
//
//   node tools/store-shots.mjs <raw dir> store/ios ios
//   node tools/store-shots.mjs <raw dir> store/ipad ipad
//   node tools/store-shots.mjs <raw dir> store/android android
//   node tools/store-shots.mjs - store/android feature
//   node tools/store-shots.mjs <raw dir> public share
//
// Sizes: iPhone 6.9" 1320×2868 (App Store scales it for smaller iPhones),
// iPad 13" 2064×2752, Android phone 1080×2160 (Play allows up to 2:1).
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { logoSvg } from "../station-logo.js";
import { W_ALPHA } from "../app-icons.js";
import { BANNER, bannerSvg } from "./app-icon.mjs";

const [raw, out, kind] = process.argv.slice(2);
const ROOT = new URL("..", import.meta.url);
const font = readFileSync(
  new URL("node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2", ROOT),
).toString("base64");
const SIZES = {
  ios: { width: 1320, height: 2868 },
  ipad: { width: 2064, height: 2752 },
  android: { width: 1080, height: 2160 },
};
const RAW = { ios: "store", ipad: "ipad", android: "play" };
// How round each screen's corners are, as a share of its width.
const CORNERS = { ios: 0.13, ipad: 0.025, android: 0.09 };
// One line each: what the screen is for, in the station's plain voice.
const CAPTIONS = {
  listen: "WXPN, XPN2 and Homegrown, live",
  sheet: "Follow your shows and get a reminder",
  favorites: "Heart a song to keep it",
  videos: "World Cafe sessions to watch",
  concerts: "Concerts around Philadelphia",
  alarm: "Wake up to WXPN",
};
const ORDER = Object.keys(CAPTIONS);

const page = (body, { width, height }) => `<!doctype html><html><head><style>
@font-face { font-family: Figtree; src: url(data:font/woff2;base64,${font}) format("woff2"); font-weight: 300 900; }
* { box-sizing: border-box; margin: 0; }
html, body { width: ${width}px; height: ${height}px; overflow: hidden; }
body { background: #f5f5f3; color: #111111; font-family: Figtree, sans-serif; }
</style></head><body>${body}</body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});
mkdirSync(out, { recursive: true });

if (kind === "feature") {
  // Google Play's 1024×500 feature graphic: the app icon's record, and the
  // station beside it.
  const p = await browser.newPage({ viewport: BANNER });
  await p.setContent(
    page(
      `<style>.station-logo { width: 400px } .station-logo-w { opacity: ${W_ALPHA} } svg { display: block }</style>
      ${bannerSvg()}
      <div style="position:absolute;left:72px;top:104px;color:#fff;white-space:nowrap">
        ${logoSvg()}
        <p style="margin-top:44px;font-size:36px;font-weight:700;letter-spacing:-0.01em">88.5 FM Philadelphia</p>
        <p style="margin-top:4px;font-size:27px;font-weight:500">Live and on demand</p>
      </div>`,
      BANNER,
    ),
  );
  await p.screenshot({ path: join(out, "feature-graphic.png") });
} else if (kind === "share") {
  // The 1200×630 card a link to the preview shows (vite.config.js): what it
  // is, beside two phones that run off the bottom.
  const size = { width: 1200, height: 630 };
  const phone = (shot, left, top) =>
    `<img src="data:image/png;base64,${readFileSync(join(raw, `${shot}.png`)).toString("base64")}" style="position:absolute;left:${left}px;top:${top}px;width:250px;box-sizing:content-box;border:6px solid #151515;border-radius:42px">`;
  const p = await browser.newPage({ viewport: size });
  await p.setContent(
    page(
      `<div style="position:absolute;left:72px;top:0;width:500px;height:100%;display:flex;flex-direction:column;justify-content:center">
        <style>.station-logo { width: 210px } .station-logo-w { fill: #eea571 }</style>${logoSvg()}
        <h1 style="margin-top:44px;font-size:54px;font-weight:700;line-height:1.05;letter-spacing:-0.03em">The WXPN app,<br>in preview</h1>
        <p style="margin-top:20px;font-size:23px;line-height:1.4;color:#5c5c59;text-wrap:balance">Listen live, see what’s playing, save songs, follow shows and find concerts.</p>
        <p style="margin-top:44px;font-size:18px;color:#5c5c59">Shown with sample content</p>
      </div>
      ${phone("phone-listen-light", 582, 92)}
      ${phone("phone-favorites-dark", 866, 164)}`,
      size,
    ),
  );
  await p.screenshot({ path: join(out, "share-card.jpg"), type: "jpeg", quality: 90 });
} else {
  const size = SIZES[kind];
  const pad = Math.round(size.width * 0.085);
  const type = Math.round(size.width * 0.072);
  const files = readdirSync(raw);
  let n = 0;
  for (const key of ORDER) {
    const file = `${RAW[kind]}-${key}-light.png`;
    // Fewer screens for some (the iPad's is Listen alone).
    if (!files.includes(file)) continue;
    const shot = readFileSync(join(raw, file)).toString("base64");
    const p = await browser.newPage({ viewport: size });
    // The caption, with room for two lines on every one, so the screens line
    // up from one picture to the next. Below it, as wide, the whole screen,
    // its rim and corners as on the device.
    await p.setContent(
      page(
        `<div style="display:flex;flex-direction:column;align-items:center;height:100%;padding:${pad}px ${pad}px ${pad * 0.6}px">
          <h1 style="height:${Math.round(type * 2.2 + pad * 0.7)}px;font-size:${type}px;font-weight:700;line-height:1.1;letter-spacing:-0.025em;text-wrap:balance">${CAPTIONS[key]}</h1>
          <img id="screen" src="data:image/png;base64,${shot}" style="display:block;flex:1;min-height:0;box-sizing:content-box;border:${Math.round(size.width * 0.009)}px solid #151515">
        </div>`,
        size,
      ),
    );
    await p.locator("#screen").evaluate((img, share) => {
      img.style.borderRadius = `${img.offsetWidth * share}px`;
      img.previousElementSibling.style.width = `${img.offsetWidth}px`;
    }, CORNERS[kind]);
    n += 1;
    await p.screenshot({
      path: join(out, `${String(n).padStart(2, "0")}-${key}.jpg`),
      type: "jpeg",
      quality: 90,
    });
    await p.close();
  }
}
await browser.close();
