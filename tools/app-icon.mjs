// Writes the app's icon (app-icons.js) everywhere the phones, the web and the
// stores need it, in every coloring a listener can choose, and the pictures
// drawn like it. docs/design-system.md (App icon) has the rules.
//
//   node tools/app-icon.mjs
//
// writes:
//   brand/app-icon.svg, app-icon-1024.png   the drawing itself
//   public/icons/*                          for the web, and station-art.jpg:
//                                           the picture for whatever has none
//                                           of its own
//   store/android/icon-512.png              Google Play's listing
//   ios/App/App/AppIcon.icon,               Apple's layered icons: iPhone adds
//     AppIcon-<id>.icon                     the light, the shadows and its
//                                           dark, tinted and clear versions
//   android/app/src/main/res/               Android's: two layers and one in a
//     mipmap-anydpi-v26, drawable,          single color, and a whole icon for
//     mipmap-xxhdpi                         Android 7, which has no layers
//   StationArt.imageset (WXPNWidget),       the widgets' picture before a
//     drawable-nodpi/station_art.jpg        song's cover is known
//   car-<id>.imageset (App),                CarPlay's and Android Auto's list,
//     drawable-nodpi/car_<id>.jpg           and their player before a cover
//
// A new coloring also needs its lines in AndroidManifest.xml and Xcode's
// project; tests/app-icon.test.mjs says which are missing.
//
// Needs Playwright's Chromium. The test keeps what is plain text here in step
// with the drawing.
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  APP_ICONS,
  DEFAULT_ICON,
  LOGO_AT,
  SIDE,
  W_ALPHA,
  appIcon,
  atNight,
  iconSvg,
  logo,
  logoColor,
  record,
  recordShapes,
} from "../app-icons.js";
import { LOGO_W, LOGO_XPN } from "../station-logo.js";

const MAIN = appIcon(DEFAULT_ICON);
const NOTE = "Drawn by tools/app-icon.mjs from app-icons.js: change that, not this.";
/** So much more around the icon on every side. */
const around = (margin) => [-margin, -margin, SIDE + 2 * margin, SIDE + 2 * margin];

// The car's tiles: each stream in its own colors. XPN2 is the logo, smaller,
// with a 2; Homegrown isn't a part of the logo, so it's in the app's face.
const words = (text, x, y, size, more = "") =>
  `<text x="${x}" y="${y}" font-size="${size}" font-family="Figtree" font-weight="900" fill="#fff" ${more}>${text}</text>`;
const TILES = {
  xpn: iconSvg(MAIN),
  xpn2: iconSvg(appIcon("teal"), {
    inside: `<g transform="translate(18 74) scale(.8)">${logo("#fff")}</g>${words(2, 730, 418, 215)}`,
  }),
  homegrown: iconSvg(appIcon("orange"), {
    inside: words("homegrown", 512, 412, 146, 'text-anchor="middle" letter-spacing="-5"'),
  }),
};

// Google Play's banner: the same record at one end, the station at the other.
export const BANNER = { width: 1024, height: 500 };
export const bannerSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BANNER.width} ${BANNER.height}"><rect width="${BANNER.width}" height="${BANNER.height}" fill="${MAIN.ground}"/><g transform="translate(830 420) scale(1.4) translate(-512 -735)">${record(MAIN)}</g></svg>`;

// Too small for words: a browser tab gets the record alone, all of it.
const faviconSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}"><clipPath id="tile"><rect width="${SIDE}" height="${SIDE}" rx="220"/></clipPath><g clip-path="url(#tile)"><rect width="${SIDE}" height="${SIDE}" fill="${MAIN.ground}"/><g transform="translate(512 512) scale(.77) translate(-512 -735)">${record(MAIN)}</g></g></svg>`;

// --- iPhone --------------------------------------------------------------

// Apple's layered icon (Icon Composer's format): plain shapes, colored here,
// which iOS lights and shades itself, each group casting its own shadow. The
// first of a list is in front, and four groups are the most it takes. For
// its tinted and clear icons iOS uses only how light each shape is.
const srgb = (hex, alpha = 1) =>
  `srgb:${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(5)).join(",")},${alpha.toFixed(5)}`;
const byLook = (light, dark, tinted, alpha) =>
  [{ value: light }, { appearance: "dark", value: dark }, { appearance: "tinted", value: tinted }]
    .filter(({ value }) => value)
    .map(({ value, ...look }) => ({ ...look, value: { solid: srgb(value, alpha) } }));
// Dark enough behind the logo, and each ring told from the next.
const TINTED = {
  ground: "#4a4a4a",
  vinyl: "#1c1c1c",
  "light-1": "#292929",
  "light-2": "#363636",
  "light-3": "#444444",
  grooves: "#101010",
  rim: "#8c8c8c",
  label: "#c4c4c4",
  rims: ["#b8b8b8", "#8a8a8a", "#d6d6d6", "#6e6e6e", "#9e9e9e", "#585858"],
};
const group = (name, layers, shadow) => ({
  name,
  layers,
  shadow,
  specular: true,
  translucency: { enabled: false, value: 0.5 },
});

export const layeredIcon = (icon) => {
  const night = atNight(icon);
  const dark = recordShapes(night);
  const layers = recordShapes(icon).map(({ name, color }, i) => ({
    name,
    "image-name": `${name}.svg`,
    glass: !/^(grooves|light)/.test(name),
    "fill-specializations": byLook(
      color,
      dark[i].color,
      TINTED[name] ?? TINTED.rims[Number(name.split("-")[1]) - 1],
    ),
  }));
  const letters = (name, alpha) => ({
    name,
    "image-name": `${name}.svg`,
    glass: true,
    "fill-specializations": byLook(logoColor(icon), logoColor(icon), "#ffffff", alpha),
  });
  return {
    "fill-specializations": byLook(icon.ground, night.ground, TINTED.ground),
    groups: [
      group("Logo", [letters("xpn", 1), letters("w", W_ALPHA)], { kind: "neutral", opacity: 0.4 }),
      group("Label", layers.slice(5).reverse(), { kind: "neutral", opacity: 0.4 }),
      group("Vinyl", layers.slice(0, 5).reverse(), { kind: "neutral", opacity: 0.5 }),
    ],
    "supported-platforms": { squares: "shared" },
  };
};

const shape = (inside) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 ${SIDE} ${SIDE}">${inside}</svg>\n`;
const whole = (d) => `<path fill="#fff" fill-rule="evenodd" d="${d}"/>`;
const inPlace = (inside) =>
  `<g transform="translate(${LOGO_AT.x.toFixed(2)} ${LOGO_AT.y.toFixed(2)}) scale(${LOGO_AT.scale.toFixed(4)})">${inside}</g>`;
/** An icon's name in the iPhone's app: the default has no more to it. */
export const iosName = ({ id }) => (id === DEFAULT_ICON ? "AppIcon" : `AppIcon-${id}`);
const iosFiles = (icon) => {
  const folder = `ios/App/App/${iosName(icon)}.icon`;
  return {
    [`${folder}/icon.json`]: `${JSON.stringify(layeredIcon(icon), null, 2)}\n`,
    [`${folder}/Assets/xpn.svg`]: shape(inPlace(LOGO_XPN.map(whole).join(""))),
    [`${folder}/Assets/w.svg`]: shape(inPlace(whole(LOGO_W))),
    ...Object.fromEntries(
      recordShapes(icon).map(({ name, path }) => [
        `${folder}/Assets/${name}.svg`,
        shape(whole(path)),
      ]),
    ),
  };
};

// --- Android -------------------------------------------------------------

const RES = "android/app/src/main/res";
const XML = `<?xml version="1.0" encoding="utf-8"?>\n<!-- ${NOTE} -->\n`;
const SPACE = 'xmlns:android="http://schemas.android.com/apk/res/android"';
// A layer is 108 units, of which a launcher shows the middle 72: the icon,
// with half as much again around it.
const layer = (inside) => `${XML}<vector ${SPACE}
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="1536"
    android:viewportHeight="1536">
${inside}
</vector>
`;
const vectorPath = (d, color, alpha = 1) => `        <path
            android:fillColor="${color}"
            android:fillAlpha="${alpha}"
            android:fillType="evenOdd"
            android:pathData="${d}" />`;
const placed = ({ x, y, scale = 1 }, paths) => `    <group
        android:scaleX="${scale.toFixed(4)}"
        android:scaleY="${scale.toFixed(4)}"
        android:translateX="${(256 + x).toFixed(2)}"
        android:translateY="${(256 + y).toFixed(2)}">
${paths.join("\n")}
    </group>`;
const letters = (color) =>
  placed(LOGO_AT, [
    vectorPath(LOGO_W, color, W_ALPHA),
    ...LOGO_XPN.map((d) => vectorPath(d, color)),
  ]);
const ORIGIN = { x: 0, y: 0 };
/** An icon's name among Android's pictures. */
export const androidName = ({ id }) => (id === DEFAULT_ICON ? "ic_launcher" : `ic_launcher_${id}`);
const androidFiles = (icon) => {
  const name = androidName(icon);
  // The white logo is one file for all of them.
  const front = `${icon.logo ? name : "ic_launcher"}_foreground`;
  const adaptive = `${XML}<adaptive-icon ${SPACE}>
    <background android:drawable="@drawable/${name}_background" />
    <foreground android:drawable="@drawable/${front}" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;
  return {
    [`${RES}/mipmap-anydpi-v26/${name}.xml`]: adaptive,
    [`${RES}/mipmap-anydpi-v26/${name}_round.xml`]: adaptive,
    [`${RES}/drawable/${front}.xml`]: layer(letters(logoColor(icon))),
    [`${RES}/drawable/${name}_background.xml`]: layer(
      [
        `    <path android:fillColor="${icon.ground}" android:pathData="M0 0H1536V1536H0Z" />`,
        placed(
          ORIGIN,
          recordShapes(icon).map(({ path, color }) => vectorPath(path, color)),
        ),
      ].join("\n"),
    ),
  };
};
// Themed icons (Android 13 and later) take their color from the wallpaper,
// so the record is told from the logo by its strength.
const STRENGTH = { vinyl: 0.3, rim: 0.9 };
const monochrome = () =>
  layer(
    [
      placed(
        ORIGIN,
        recordShapes({ vinyl: "#ffffff", shine: "#ffffff", rim: "" })
          .filter(({ name }) => name in STRENGTH)
          .map(({ name, path }) => vectorPath(path, "#FFFFFF", STRENGTH[name])),
      ),
      letters("#FFFFFF"),
    ].join("\n"),
  );
// Android 7 has no layers: a whole icon, in its own shape, with a margin.
const oldAndroid = (icon, round) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${around(48).join(" ")}"><clipPath id="shape">${round ? '<circle cx="512" cy="512" r="512"/>' : `<rect width="${SIDE}" height="${SIDE}" rx="200"/>`}</clipPath><g clip-path="url(#shape)">${iconSvg(icon).replace("<svg ", `<svg width="${SIDE}" height="${SIDE}" `)}</g></svg>`;

/** An Xcode image set of one picture: its description, and where the picture goes. */
const imageSet = (catalog, name) => {
  const folder = `ios/App/${catalog}/Assets.xcassets/${name}.imageset`;
  const images = [{ filename: `${name}.jpg`, idiom: "universal" }];
  const info = { author: "xcode", version: 1 };
  return {
    picture: `${folder}/${name}.jpg`,
    text: { [`${folder}/Contents.json`]: `${JSON.stringify({ images, info }, null, 2)}\n` },
  };
};
const STATION_ART = imageSet("WXPNWidget", "StationArt");
const CAR = Object.keys(TILES).map((id) => ({ id, ...imageSet("App", `car-${id}`) }));

/** Everything here that is text, by its path in the repo. */
export const TEXT_FILES = {
  "brand/app-icon.svg": `${iconSvg(MAIN)}\n`,
  ...Object.assign({}, ...APP_ICONS.flatMap((icon) => [iosFiles(icon), androidFiles(icon)])),
  [`${RES}/drawable/ic_launcher_monochrome.xml`]: monochrome(),
  ...STATION_ART.text,
  ...Object.assign({}, ...CAR.map(({ text }) => text)),
};

const ROOT = new URL("../", import.meta.url);

async function draw() {
  const main = iconSvg(MAIN);
  const pictures = [
    ["brand/app-icon-1024.png", main, 1024],
    ["public/icons/icon-512.png", main, 512],
    ["public/icons/icon-192.png", main, 192],
    ["public/icons/apple-touch-icon.png", main, 180],
    // Browsers that cut the icon to a shape keep the middle 80%.
    ["public/icons/maskable-512.png", iconSvg(MAIN, { view: around(76) }), 512],
    ["public/icons/favicon-32.png", faviconSvg(), 32],
    ["store/android/icon-512.png", main, 512],
    // A picture among pictures, so a photograph's format: a fifth of the size.
    ["public/icons/station-art.jpg", main, 512],
    [`${RES}/drawable-nodpi/station_art.jpg`, main, 512],
    [STATION_ART.picture, main, 512],
    ...CAR.flatMap(({ id, picture }) => [
      [picture, TILES[id], 360],
      [`${RES}/drawable-nodpi/car_${id}.jpg`, TILES[id], 360],
    ]),
    ...APP_ICONS.flatMap((icon) => [
      [`${RES}/mipmap-xxhdpi/${androidName(icon)}.png`, oldAndroid(icon, false), 144],
      [`${RES}/mipmap-xxhdpi/${androidName(icon)}_round.png`, oldAndroid(icon, true), 144],
    ]),
  ];
  const write = async (path, content) => {
    const file = new URL(path, ROOT);
    await mkdir(new URL("./", file), { recursive: true });
    await writeFile(file, content);
    console.log(path);
  };
  for (const [path, text] of Object.entries(TEXT_FILES)) await write(path, text);
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
  });
  const page = await browser.newPage();
  const face = await readFile(
    new URL(
      "node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2",
      ROOT,
    ),
    "base64",
  );
  for (const [path, svg, side] of pictures) {
    await page.setViewportSize({ width: side, height: side });
    await page.setContent(
      `<!doctype html><style>
        @font-face { font-family: Figtree; src: url(data:font/woff2;base64,${face}) format("woff2"); font-weight: 300 900 }
        body { margin: 0 }
        body > svg { display: block; width: ${side}px; height: ${side}px }
      </style>${svg}`,
    );
    await page.evaluate("document.fonts.ready");
    const kind = path.endsWith(".jpg")
      ? { type: "jpeg", quality: 92 }
      : { type: "png", omitBackground: true };
    await write(path, await page.screenshot(kind));
  }
  await browser.close();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await draw();
