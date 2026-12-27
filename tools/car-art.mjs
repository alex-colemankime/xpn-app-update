// Draws the stations' tiles for the car screens (CarPlay's list, Android
// Auto's list and Now Playing before a song's artwork arrives): WXPN's logo,
// and the others lettered like it, in ink on the app's page, as Listen shows a
// station with no artwork (styles/listen.css, .station-art). Writes them into
// the iOS asset catalog (car-<id>.imageset) and Android's res/drawable-nodpi
// (car_<id>.png).
//
//   node tools/car-art.mjs
//
// Needs Playwright's Chromium.
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { logoSvg } from "../station-logo.js";

const STATIONS = [
  { id: "xpn", mark: logoSvg() },
  { id: "xpn2", mark: "xpn2", size: 128 },
  { id: "homegrown", mark: "homegrown", size: 66 },
];
const SIDE = 360;
const IOS = new URL("../ios/App/App/Assets.xcassets/", import.meta.url);
const ANDROID = new URL("../android/app/src/main/res/drawable-nodpi/", import.meta.url);

const font = await readFile(
  new URL(
    "../node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2",
    import.meta.url,
  ),
  "base64",
);

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});
const page = await browser.newPage({ viewport: { width: SIDE, height: SIDE } });
await mkdir(ANDROID, { recursive: true });
for (const { id, mark, size = 0 } of STATIONS) {
  await page.setContent(
    `<style>@font-face { font-family: Figtree; font-weight: 300 900; src: url(data:font/woff2;base64,${font}) }
      body { margin: 0; height: 100vh; display: grid; place-items: center; background: #f5f5f3;
        color: #111111; font: 800 ${size}px Figtree; letter-spacing: -0.08em }
      div { position: relative; top: -0.09em }
      .station-logo { width: 280px } .station-logo-w { opacity: 0.66 }</style><div>${mark}</div>`,
  );
  await page.evaluate("document.fonts.ready");
  const png = await page.screenshot();
  const set = new URL(`car-${id}.imageset/`, IOS);
  await mkdir(set, { recursive: true });
  await writeFile(new URL(`car-${id}.png`, set), png);
  await writeFile(
    new URL("Contents.json", set),
    `${JSON.stringify(
      {
        images: [{ filename: `car-${id}.png`, idiom: "universal" }],
        info: { author: "xcode", version: 1 },
      },
      null,
      2,
    )}\n`,
  );
  await writeFile(new URL(`car_${id}.png`, ANDROID), png);
  console.log(id);
}
await browser.close();
