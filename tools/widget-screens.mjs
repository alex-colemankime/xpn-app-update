// Draws the Android home screen widget on the screens page (design/screens):
// the 4 by 2 block, light and dark, Motion Sickness on WXPN during World
// Cafe, as in the app's own shots. A drawing of the widget as
// res/layout/wxpn_widget.xml lays it out, on the song's wash (worked out from
// the artwork by art-tint.js, as the app does), on a plain home screen (the
// other icons are blank tiles). The iPhone's are screenshots from the iOS
// Simulator. Writes PNGs to SCREENS_OUT (screens-out/); they go into
// design/screens/img as WebP. Nothing here ships in the app.
//
//   node tools/widget-screens.mjs
//
// Needs Playwright's Chromium and the Inter font. The artwork comes from
// SCREENS_ART when set, else from Apple's catalog, as the lock screens' does.
import { chromium } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { averageTint, pickTint, themeTints } from "../art-tint.js";

const OUT = process.env.SCREENS_OUT || "screens-out";
await mkdir(OUT, { recursive: true });

const NOW = {
  station: "WXPN",
  title: "Motion Sickness",
  artist: "Phoebe Bridgers",
  show: "World Cafe",
};
const SONG = { title: NOW.title, artist: NOW.artist };

// From SCREENS_ART (a folder of <title slug>.jpg, as for capture-screens.mjs),
// else Apple's catalog.
async function artwork() {
  if (process.env.SCREENS_ART) {
    const file = await readFile(`${process.env.SCREENS_ART}/motion-sickness.jpg`).catch(() => null);
    if (file) return `data:image/jpeg;base64,${file.toString("base64")}`;
  }
  const term = encodeURIComponent(`${SONG.artist} ${SONG.title}`);
  const response = await fetch(
    `https://itunes.apple.com/search?term=${term}&entity=song&limit=10&country=US`,
  );
  const { results = [] } = await response.json();
  const hit = results.find((r) => r.artistName === SONG.artist) || results[0];
  const image = await fetch(hit.artworkUrl100.replace("100x100bb", "600x600bb"));
  return `data:image/jpeg;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
}
const ART = await artwork();

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

// The song's wash, read from the artwork as the app reads it (art-tint.js).
const pixels = await page.evaluate(async (src) => {
  // Runs in the page: its Image and document.
  const img = new globalThis.Image();
  img.src = src;
  await img.decode();
  const canvas = Object.assign(globalThis.document.createElement("canvas"), {
    width: 24,
    height: 24,
  });
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, 24, 24);
  return [...ctx.getImageData(0, 0, 24, 24).data];
}, ART);
const tint = themeTints(pickTint(pixels) || averageTint(pixels));

// The widget's colors (WxpnWidget.kt, res/values*/colors.xml), on the wash.
const C = {
  light: {
    surface: tint?.wash?.light || "#ffffff",
    ink: "#111111",
    muted: "#5c5c59",
    fill: "#333331",
    key: "#ea7421",
  },
  dark: {
    surface: tint?.wash?.dark || "#1d1d1d",
    ink: "#f0f0ed",
    muted: "#a2a29f",
    fill: "#e8e7e3",
    key: "#b85915",
  },
};
const WALL = {
  light: "linear-gradient(180deg,#eef1ee 0%,#e4ebe7 100%)",
  dark: "radial-gradient(90% 40% at 70% 0%,#2f4544 0%,transparent 70%),linear-gradient(180deg,#1c2624 0%,#191e1d 100%)",
};
const TILE = { light: "rgba(255,255,255,.55)", dark: "rgba(255,255,255,.12)" };
const pause = (color) =>
  `<svg width="18" height="18" viewBox="0 0 24 24"><path fill="${color}" d="M7 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm7 0h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/></svg>`;

// The streams across the top: the one playing in ink, bold and underlined.
const stream = (c) =>
  `<div style="display:flex;gap:14px;white-space:nowrap;font-size:13px">${[
    "WXPN",
    "XPN2",
    "Homegrown",
  ]
    .map((name) =>
      name === NOW.station
        ? `<b style="color:${c.ink};text-decoration:underline;text-underline-offset:2px">${name}</b>`
        : `<span style="color:${c.muted}">${name}</span>`,
    )
    .join("")}</div>`;
const song = (c, size = 17) =>
  `<div><div style="font-size:${size}px;font-weight:700;color:${c.ink};line-height:1.2">${NOW.title}</div><div style="font-size:14px;color:${c.muted};margin-top:2px">${NOW.artist}</div></div>`;
const key = (c, radius = 12, side = 44) =>
  `<div style="width:${side}px;height:${side}px;border-radius:${radius}px;background:${c.fill};display:grid;place-items:center;flex:none">${pause(c.key)}</div>`;

// The block: artwork beside the stream, the song, the show and play.
const block = (c, { height, radius, pad, art }) => `
  <div style="height:${height}px;border-radius:${radius}px;background:${c.surface};padding:${pad}px;display:flex;gap:14px;box-shadow:0 8px 24px rgb(0 0 0 / .12)">
    <img src="${ART}" style="height:100%;aspect-ratio:1;object-fit:cover;border-radius:${art}px;flex:none;box-shadow:0 2px 6px rgb(0 0 0 / .18)">
    <div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between">
      ${stream(c)}
      ${song(c)}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span style="font-size:12px;color:${c.muted}">${NOW.show}</span>${key(c, radius === 22 ? 12 : 14, radius === 22 ? 44 : 48)}
      </div>
    </div>
  </div>`;

const tiles = (theme, n, size, gap, radius) =>
  `<div style="display:grid;grid-template-columns:repeat(4,${size}px);gap:${gap}px;justify-content:space-between">${Array.from(
    { length: n },
    () =>
      `<div style="width:${size}px;height:${size}px;border-radius:${radius}px;background:${TILE[theme]}"></div>`,
  ).join("")}</div>`;

function android(theme) {
  const c = C[theme];
  const ink = theme === "dark" ? "#f2f2f0" : "#1b1d1c";
  return `
    <div style="position:absolute;inset:0;background:${WALL[theme]}"></div>
    <div style="position:absolute;top:14px;left:24px;font:500 15px Inter,system-ui,sans-serif;color:${ink}">2:42</div>
    <div style="position:absolute;top:58px;left:16px;right:16px;font:400 46px Inter,system-ui,sans-serif;color:${ink};letter-spacing:-1px">Tue, Oct 20</div>
    <div style="position:absolute;top:150px;left:16px;right:16px;display:grid;gap:28px">
      ${block(c, { height: 176, radius: 24, pad: 12, art: 14 })}
      ${tiles(theme, 8, 60, 28, 30)}
    </div>
    <div style="position:absolute;bottom:96px;left:16px;right:16px;height:56px;border-radius:28px;background:${TILE[theme]}"></div>
    <div style="position:absolute;bottom:22px;left:16px;right:16px">${tiles(theme, 4, 60, 0, 30)}</div>`;
}

for (const theme of ["light", "dark"]) {
  await page.setContent(
    `<!doctype html><style>*{box-sizing:border-box;margin:0}html,body{width:390px;height:844px;overflow:hidden}body{font-family:Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;position:relative}</style><body>${android(theme)}</body>`,
  );
  await page.waitForLoadState("networkidle");
  const path = `${OUT}/widget-android-${theme}.png`;
  await page.screenshot({ path });
  console.log(path);
}
await browser.close();
