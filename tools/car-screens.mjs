// Draws the car screens on the screens page (design/screens): CarPlay's
// first list and Now Playing, and Android Auto's Now Playing, with
// Motion Sickness on WXPN as in the app's own shots. The cars draw these
// themselves from what the app gives them (CarPlaySceneDelegate.swift,
// WxpnCarService.kt): the stations with their tiles (tools/car-art.mjs), and
// the song, artist and artwork. These are drawings of those templates, not
// screenshots. Writes PNGs to SCREENS_OUT (screens-out/); they go into
// design/screens/img as WebP.
//
//   node tools/car-screens.mjs
//
// Needs Playwright's Chromium and the Inter font. The artwork is found
// as the app's shots' is (song-art.mjs).
import { chromium } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { drawnArt } from "./song-art.mjs";

const OUT = process.env.SCREENS_OUT || "screens-out";
await mkdir(OUT, { recursive: true });
const W = 800;
const H = 480;

const data = async (path, type) =>
  `data:${type};base64,${(await readFile(new URL(path, import.meta.url))).toString("base64")}`;
const TILES = {
  xpn: await data("../android/app/src/main/res/drawable-nodpi/car_xpn.png", "image/png"),
  xpn2: await data("../android/app/src/main/res/drawable-nodpi/car_xpn2.png", "image/png"),
  homegrown: await data(
    "../android/app/src/main/res/drawable-nodpi/car_homegrown.png",
    "image/png",
  ),
};
const ICON = await data("../public/icons/icon-192.png", "image/png");

const ART = await drawnArt({ title: "Motion Sickness", artist: "Phoebe Bridgers" });
const RECENT = [
  { title: "Billy Came Back", artist: "This is Lorelei", time: "2:56pm", saved: true },
  { title: "I Don't Have the Heart", artist: "Sharp Pins", time: "2:52pm", saved: true },
  { title: "Right Back to It", artist: "Waxahatchee", time: "2:40pm", saved: false },
];
for (const song of RECENT) song.art = await drawnArt(song);

const STATIONS = [
  ["xpn", "WXPN", "88.5 FM · Public Radio"],
  ["xpn2", "XPN2", "XPoNential Radio"],
  ["homegrown", "Homegrown", "Philadelphia’s local music"],
];
const bars = `<svg width="18" height="14" viewBox="0 0 18 14"><g fill="#4aa3ff"><rect x="0" y="5" width="3" height="9" rx="1"/><rect x="5" y="0" width="3" height="14" rx="1"/><rect x="10" y="3" width="3" height="11" rx="1"/><rect x="15" y="7" width="3" height="7" rx="1"/></g></svg>`;

// CarPlay's dock down the left: the time, the app and the system's icons.
const dock = `
  <div style="position:absolute;inset:0 auto 0 0;width:78px;background:#1c1c1e;display:flex;flex-direction:column;align-items:center;gap:18px;padding-top:14px">
    <div style="font:600 15px Inter;color:#fff">2:42</div>
    ${[null, ICON, null, null]
      .map(
        (icon) =>
          `<div style="width:48px;height:48px;border-radius:12px;background:#3a3a3c;overflow:hidden">${icon ? `<img src="${icon}" style="width:100%;height:100%">` : ""}</div>`,
      )
      .join("")}
  </div>`;

// A song's heart.
const heart = (size, full) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><path d="M12 20.5C5.5 15.6 3 12.4 3 8.9 3 6.2 5.1 4.2 7.6 4.2c1.8 0 3.4 1 4.4 2.6 1-1.6 2.6-2.6 4.4-2.6C18.9 4.2 21 6.2 21 8.9c0 3.5-2.5 6.7-9 11.6z" fill="${full ? "#fff" : "none"}" stroke="#fff" stroke-width="1.8"/></svg>`;
const PAUSE = "M1 0h7v28H1zM14 0h7v28h-7z";
const skip = (on) =>
  `<svg width="40" height="22" viewBox="0 0 31 17" ${on ? 'style="transform:scaleX(-1)"' : ""}><path d="M15 0v17L0 8.5zM31 0v17L16 8.5z" fill="#fff"/></svg>`;
// Both cars wash the screen in the artwork's colors.
const wash = (light) =>
  `<img src="${ART}" style="position:absolute;left:-10%;top:-60%;width:120%;filter:blur(70px) saturate(1.3) brightness(${light})">`;
const row = (img, name, line, end = "") => `
  <div style="display:flex;align-items:center;gap:14px;height:60px;padding:0 14px">
    <img src="${img}" style="width:48px;height:48px;border-radius:7px">
    <div style="flex:1"><div style="font:600 18px Inter">${name}</div><div style="font:400 14px Inter;color:#98989f;margin-top:2px">${line}</div></div>
    ${end}
  </div>`;

const carplayList = () => `
  <div style="position:absolute;inset:0;background:#000">${dock}
    <div style="position:absolute;inset:0 0 0 78px;padding:12px 26px;color:#fff;overflow:hidden">
      <div style="font:700 20px Inter;text-align:center;margin-bottom:4px">Listen live</div>
      ${STATIONS.map(([id, name, line], i) => `<div style="border-radius:12px;background:${i ? "none" : "#2c2c2e"}">${row(TILES[id], name, i ? line : "World Cafe · until 4pm", i ? "" : bars)}</div>`).join("")}
      <div style="font:600 14px Inter;color:#98989f;padding:8px 14px 2px">Recently played on WXPN</div>
      ${RECENT.map((s) => row(s.art, s.title, `${s.artist} · ${s.time}`, heart(24, s.saved))).join("")}
    </div>
  </div>`;

// Laid out as "Now playing template" is in Apple's CarPlay Developer Guide.
const key = (inside, on = false) =>
  `<div style="width:78px;height:46px;border-radius:10px;display:grid;place-items:center;background:${on ? "#ffffff4d" : "none"};font:700 19px Inter">${inside}</div>`;
const line = `<i style="flex:1;height:5px;border-radius:3px;background:#ffffff55"></i>`;
const carplayNowPlaying = () => `
  <div style="position:absolute;inset:0;background:#000;color:#fff;overflow:hidden">${wash(0.55)}${dock}
    <div style="position:absolute;left:104px;top:18px;width:46px;height:46px;border-radius:50%;background:#ffffff2e;display:grid;place-items:center"><svg width="14" height="22" viewBox="0 0 14 22"><path d="M11 2L3 11l8 9" stroke="#fff" stroke-width="3" fill="none"/></svg></div>
    <div style="position:absolute;top:18px;right:22px;padding:0 18px;font:600 16px/46px Inter;background:#ffffff2e;border-radius:23px">Recently played</div>
    <img src="${ART}" style="position:absolute;left:530px;top:112px;width:248px;border-radius:10px">
    <div style="position:absolute;left:104px;top:120px;width:408px;text-align:center">
      <div style="font:700 28px Inter">Motion Sickness</div>
      <div style="font:500 18px Inter;margin-top:8px">Phoebe Bridgers · Stranger in the Alps</div>
      <div style="font:400 17px Inter;color:#ffffffb8;margin-top:6px">World Cafe on WXPN</div>
    </div>
    <!-- The skip buttons step between the stations (player-core.js). -->
    <div style="position:absolute;left:104px;top:258px;width:408px;display:flex;justify-content:space-around;align-items:center">${skip()}<svg width="36" height="46" viewBox="0 0 22 28"><path d="${PAUSE}" fill="#fff"/></svg>${skip(true)}</div>
    <div style="position:absolute;left:112px;right:22px;top:376px;display:flex;align-items:center;gap:14px;font:700 13px Inter;letter-spacing:.06em">${line}LIVE${line}</div>
    <div style="position:absolute;left:78px;right:0;top:412px;display:flex;justify-content:center;gap:22px">
      ${key(heart(34, true))}${key("xpn", true)}${key("xpn2")}${key("HG")}${key('<svg width="30" height="8"><g fill="#fff"><circle cx="4" cy="4" r="3.5"/><circle cx="15" cy="4" r="3.5"/><circle cx="26" cy="4" r="3.5"/></g></svg>')}
    </div>
  </div>`;

// Laid out as the pictures in Google's "Customize playback controls" are.
const white = (size, paths) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="#fff">${paths}</svg>`;
const autoNowPlaying = () => `
  <div style="position:absolute;inset:0;background:#0b0d0f;color:#fff;overflow:hidden">${wash(0.35)}
    <div style="position:absolute;left:0;right:0;bottom:0;height:76px;background:#000;display:flex;align-items:center;justify-content:space-between;padding:0 40px;font:500 18px Inter">
      ${white(28, [3, 10, 17].flatMap((x) => [3, 10, 17].map((y) => `<rect x="${x}" y="${y}" width="4" height="4"/>`)).join(""))}2:42
    </div>
    <div style="position:absolute;left:40px;top:28px;display:flex;align-items:center;gap:12px;font:500 18px Inter"><img src="${ICON}" style="width:28px;border-radius:6px">WXPN</div>
    <div style="position:absolute;right:42px;top:26px">${white(34, '<path d="M3 5h12v2H3zM3 10h12v2H3zM3 15h7v2H3zM14 13l6 3.5-6 3.5z"/>')}</div>
    <img src="${ART}" style="position:absolute;left:96px;top:84px;width:180px;border-radius:8px">
    <div style="position:absolute;left:306px;top:112px">
      <div style="font:600 30px Inter">Motion Sickness</div>
      <div style="font:400 19px Inter;margin-top:10px">Phoebe Bridgers · Stranger in the Alps</div>
      <div style="font:400 17px Inter;color:#ffffffb0;margin-top:8px">World Cafe on WXPN</div>
    </div>
    <div style="position:absolute;left:96px;right:96px;top:300px;height:72px;display:grid;grid-template-columns:repeat(5,1fr);place-items:center">
      ${heart(34, true)}${white(34, '<path d="M4 5h2.5v14H4zM20 5v14L8.5 12z"/>')}
      <div style="width:72px;height:72px;border-radius:18px;background:#8fc3e6;display:grid;place-items:center"><svg width="24" height="30" viewBox="0 0 22 28"><path d="${PAUSE}" fill="#10222e"/></svg></div>
      ${white(34, '<path d="M17.5 5H20v14h-2.5zM4 5v14l11.5-7z"/>')}${white(36, '<path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z"/>')}
    </div>
  </div>`;

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
for (const [name, draw] of Object.entries({
  "car-carplay-list": carplayList,
  "car-carplay-playing": carplayNowPlaying,
  "car-auto-playing": autoNowPlaying,
})) {
  await page.setContent(
    `<!doctype html><style>*{box-sizing:border-box;margin:0}html,body{width:${W}px;height:${H}px;overflow:hidden}body{font-family:Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;position:relative}</style><body>${draw()}</body>`,
  );
  const path = `${OUT}/${name}.png`;
  await page.screenshot({ path });
  console.log(path);
}
await browser.close();
