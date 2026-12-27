// Writes the app's icon (brand/app-icon.svg) at every size the phones, the
// web and the stores need, and both apps' launch screens. After a change to
// the drawing, the station's logo or the page's colors:
//
//   node tools/app-icon.mjs
//
// Needs Playwright's Chromium.
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { logoSvg } from "../station-logo.js";

const ROOT = new URL("../", import.meta.url);
const RES = "android/app/src/main/res";

// Each file, its size in pixels, and how it differs from the whole square
// icon: `around` shows that much more of the drawing on every side (the icon
// is 1024 wide), `radius` rounds its corners, and `hide` leaves a part out.
const FILES = [
  ["brand/app-icon-1024.png", 1024],
  ["ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", 1024],
  ["public/icons/icon-512.png", 512],
  ["public/icons/icon-192.png", 192],
  ["public/icons/apple-touch-icon.png", 180],
  ["public/icons/favicon-32.png", 32, { radius: 200 }],
  // Browsers that cut the icon to a shape keep the middle 80%.
  ["public/icons/maskable-512.png", 512, { around: 76 }],
  // The picture for whatever has none of its own, in a photograph's format:
  // far fewer bytes.
  ["public/icons/station-art.jpg", 512],
  [`${RES}/drawable-nodpi/widget_station_art.jpg`, 360],
  // Android's icon is two layers, of which a launcher shows the middle two
  // thirds, in a shape of its own.
  [`${RES}/mipmap-xxxhdpi/ic_launcher_background.png`, 432, { around: 256, hide: "logo" }],
  [`${RES}/mipmap-xxxhdpi/ic_launcher_foreground.png`, 432, { around: 256, hide: "scene" }],
  // Android 7 has no layers: whole icons, in either shape.
  ...Object.entries({ ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }).flatMap(
    ([density, size]) => [
      [`${RES}/mipmap-${density}/ic_launcher.png`, size, { around: 48, radius: 200 }],
      [`${RES}/mipmap-${density}/ic_launcher_round.png`, size, { around: 48, radius: 512 }],
    ],
  ),
];

// In the browser: drawn large and then made smaller, so the cloth's threads
// blend into its color at small sizes instead of turning to noise.
/* global document, Image, createImageBitmap */
async function draw({ svg, size, around = 0, radius = 0, hide }) {
  const side = 1024 + 2 * around;
  const picture = new Image();
  const view = `viewBox="${-around} ${-around} ${side} ${side}" width="${side}" height="${side}"`;
  const only = hide ? `<style>#${hide} { display: none }</style></svg>` : "</svg>";
  picture.src = `data:image/svg+xml,${encodeURIComponent(
    svg.replace('viewBox="0 0 1024 1024"', view).replace("</svg>", only),
  )}`;
  await picture.decode();
  const large = Object.assign(document.createElement("canvas"), { width: side, height: side });
  const pen = large.getContext("2d");
  if (radius) {
    pen.beginPath();
    pen.roundRect(around, around, 1024, 1024, radius);
    pen.clip();
  }
  pen.drawImage(picture, 0, 0);
  const canvas = document.querySelector("canvas");
  canvas.width = canvas.height = size;
  canvas.getContext("2d").drawImage(
    await createImageBitmap(large, {
      resizeWidth: size,
      resizeHeight: size,
      resizeQuality: "high",
    }),
    0,
    0,
  );
}

const svg = await readFile(new URL("brand/app-icon.svg", ROOT), "utf8");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
await page.setContent("<style>body{margin:0}canvas{display:block}</style><canvas></canvas>");
for (const [path, size, how = {}] of FILES) {
  await page.evaluate(draw, { svg, size, ...how });
  const kind = path.endsWith(".jpg")
    ? { type: "jpeg", quality: 90 }
    : { omitBackground: Boolean(how.radius || how.hide === "scene") };
  const clip = { x: 0, y: 0, width: size, height: size };
  await writeFile(new URL(path, ROOT), await page.screenshot({ clip, ...kind }));
  console.log(path);
}

// A launch screen, until the app's page is there: the station's logo as the
// header has it (styles/layout.css). The phones lay it on that page's color
// themselves (LaunchScreen.storyboard, res/values/styles.xml). Android shows a
// circle two thirds as wide as the picture, which the logo has to fit.
const LAUNCH = "ios/App/App/Assets.xcassets/Splash.imageset/Splash";
const launch = async (side, logo, ink) => {
  await page.setViewportSize({ width: side, height: side });
  await page.setContent(
    `<style>body { height: 100vh; margin: 0; display: grid; place-items: center;
      color: ${ink} }
      .station-logo { width: ${logo}px } .station-logo-w { opacity: 0.66 }</style>${logoSvg()}`,
  );
  return page.screenshot({ omitBackground: true });
};
for (const [ink, ios, android] of [
  ["#111111", "", ""],
  ["#f0f0ed", "-dark", "-night"],
]) {
  await writeFile(new URL(`${LAUNCH}${ios}@3x.png`, ROOT), await launch(504, 504, ink));
  const folder = new URL(`${RES}/drawable${android}-nodpi/`, ROOT);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL("launch_wordmark.png", folder), await launch(1152, 672, ink));
  console.log(`launch screen${ios}`);
}
await browser.close();
