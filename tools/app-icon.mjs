// Draws the app's icon, everywhere it appears, from WXPN's own logo
// (station-logo.js), and the stations' tiles in the car in the same way.
//
// "xpn", what listeners call the station, stands on the p's stem, which runs
// on down to the ground: a station's sign on its mast. Rings go out from the
// p as from a transmitter, each 1.6 times the last (XPoNential). The letters
// have an edge and cast a shadow, so the icon reads as an object, not a flat
// tile. All of it is drawn in 1024 units; `docs/design-system.md` (App icon)
// has the rules.
//
//   node tools/app-icon.mjs
//
// writes:
//   brand/app-icon.svg, app-icon-1024.png   the drawing itself
//   public/icons/*                          for the web, and station-art.jpg:
//                                           the picture for whatever has none
//                                           of its own
//   store/android/icon-512.png              Google Play's listing
//   ios/App/App/AppIcon.icon                Apple's layered icon: iPhone adds
//                                           the light, the shadows and its
//                                           dark, tinted and clear versions
//   android/app/src/main/res/mipmap-*,      Android's layers, and its version
//     drawable/ic_launcher_monochrome.xml   in one color
//   StationArt.imageset (WXPNWidget),       the widgets' picture before a
//     drawable-nodpi/station_art.jpg        song's cover is known
//   car-<id>.imageset (App),                CarPlay's and Android Auto's list,
//     drawable-nodpi/car_<id>.jpg           and their player before a cover
//
// Needs Playwright's Chromium. tests/app-icon.test.mjs keeps what is plain
// text here in step with the logo.
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { LOGO_XPN } from "../station-logo.js";

const SIDE = 1024;
// In the logo's units: "xpn" from the x's left to the n's right, the tops of
// the letters, and the p: its foot, its stem's two sides, its bowl's middle.
const LOGO = {
  left: 64.26,
  right: 195.6,
  top: 0.96,
  foot: 61.2,
  stem: [111.66, 124.9],
  bowl: [131.7, 21.4],
};
// The letters: how wide, how far down, how thick, and where the mast ends
// (past the bottom, for Android's layers, which are half as big again).
const WIDTH = 720;
const TOP = 296;
const EDGE = 19;
const GROUND = SIDE * 1.3;

const COLORS = {
  ground: "#e0640f",
  rings: ["#ea7421", "#f48733", "#ffa355"], // the largest first; the first is --action
  face: ["#fffaf4", "#fcefe2"],
  edge: ["#7a3006", "#c9692a"],
  shade: "#4a1a00",
};
// iPhone's dark icon: the same sign at night.
const NIGHT = {
  ground: ["#24160d", "#120b06"],
  rings: ["#38200f", "#5c2d0f", "#96450f"],
};

const LEFT = (SIDE - WIDTH) / 2;
const scale = WIDTH / (LOGO.right - LOGO.left);
const at = (x, y) => [LEFT + (x - LOGO.left) * scale, TOP + (y - LOGO.top) * scale];
export const CENTER = at(...LOGO.bowl).map(Math.round);
const [CX, CY] = CENTER;
export const RINGS = [2, 1, 0].map((step) => Math.round(172 * 1.6 ** step));

/** The letters as one path, the foot of the p moved down to `ground`. Its stem
 *  is a hair off straight in the logo, which would show at this length. */
export const sign = (ground = GROUND) =>
  LOGO_XPN.join(" ").replace(/(-?[\d.]+(?:e-?\d+)?),(-?[\d.]+(?:e-?\d+)?)/g, (_, x, y) => {
    const side = LOGO.stem.find((edge) => Math.abs(edge - x) < 0.05);
    const [left, down] = at(side ?? Number(x), Number(y));
    const foot = Number(y) > 50 ? ground - at(0, LOGO.foot)[1] : 0;
    return `${left.toFixed(1)},${(down + foot).toFixed(1)}`;
  });

const xpn = (more = "") => `<path ${more}fill-rule="evenodd" d="${sign()}"/>`;

const mix = (from, to, share) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(
        parseInt(from.slice(i, i + 2), 16) * (1 - share) + parseInt(to.slice(i, i + 2), 16) * share,
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

// Larger than any view of the drawing, so nothing shows an end.
const ALL = 'x="-1024" y="-1024" width="4096" height="4096"';
const blur = (id, by) =>
  `<filter id="${id}" filterUnits="userSpaceOnUse" ${ALL}><feGaussianBlur stdDeviation="${by}"/></filter>`;

const ground = ([cx, cy], radii) => {
  const rings = radii.map((r, i) => {
    const disc = (x, y, more) => `<circle cx="${cx + x}" cy="${cy + y}" r="${r}" ${more}/>`;
    return [
      disc(5, 12, `fill="${COLORS.shade}" opacity=".42" filter="url(#soft)"`),
      disc(1.5, 4, `fill="${COLORS.shade}" opacity=".29" filter="url(#near)"`),
      disc(0, 0, `fill="${COLORS.rings[i]}"`),
      `<circle cx="${cx}" cy="${cy}" r="${r - 1.1}" fill="none" stroke="url(#rim)" stroke-width="2.2"/>`,
    ].join("");
  });
  return `<rect ${ALL} fill="${COLORS.ground}"/>${rings.join("")}<rect ${ALL} fill="url(#light)"/>`;
};

// The letters again and again, a step lower and darker each time.
const edge = () =>
  Array.from(
    { length: EDGE },
    (_, i) =>
      `<use href="#sign" transform="translate(0 ${EDGE - i})" fill="${mix(...COLORS.edge, i / (EDGE - 1))}"/>`,
  ).join("");

// A wide, soft light from the upper left: the shadow drifts away from the
// letters and softens as it goes.
const letters = () => {
  const shadow = [
    [2, 5, 3, 0.38],
    [6, 13, 7, 0.3],
    [13, 26, 14, 0.25],
    [24, 44, 26, 0.2],
  ].map(
    ([x, y, by, opacity]) =>
      `<use href="#sign" transform="translate(${x} ${y + EDGE})" fill="${COLORS.shade}" opacity="${opacity}" filter="url(#fall-${by})"/>`,
  );
  return `${shadow.join("")}${edge()}<use href="#sign" fill="url(#face)"/>`;
};

/** The drawing, or one of its two layers ("ground", "letters"), through `view`
 *  ([left, top, width, height], in its units). A tile's own `lettering` takes
 *  the letters' place, its `rings` going out from its `center`. */
export const drawing = ({
  layer,
  view = [0, 0, SIDE, SIDE],
  lettering = xpn(),
  center = CENTER,
  rings = RINGS,
} = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(" ")}">
<defs>
${[blur("near", 2), blur("soft", 9), ...[3, 7, 14, 26].map((by) => blur(`fall-${by}`, by))].join("\n")}
<linearGradient id="rim" x1=".2" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset=".7" stop-color="${COLORS.shade}" stop-opacity="0"/><stop offset="1" stop-color="${COLORS.shade}" stop-opacity=".16"/></linearGradient>
<linearGradient id="light" gradientUnits="userSpaceOnUse" x1="256" y1="0" x2="512" y2="1024"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#7a2600" stop-opacity=".1"/></linearGradient>
<linearGradient id="face" gradientUnits="userSpaceOnUse" x1="300" y1="${TOP}" x2="420" y2="1024"><stop offset="0" stop-color="${COLORS.face[0]}"/><stop offset="1" stop-color="${COLORS.face[1]}"/></linearGradient>
<g id="sign">${lettering}</g>
</defs>
${layer === "letters" ? "" : ground(center, rings)}${layer === "ground" ? "" : letters()}
</svg>
`;
/** So much more around the icon on every side. */
const around = (margin) => [-margin, -margin, SIDE + 2 * margin, SIDE + 2 * margin];

// The car's tiles. XPN2 is the same sign, smaller, with a 2; Homegrown, which
// isn't a part of the logo, is set in the app's own face, in two lines so it
// can be read in a list.
const SMALLER = 0.775;
const set = (words, x, y, size) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-family="Figtree" font-weight="900">${words}</text>`;
const place = ([x, y]) => [x * SMALLER + 13, y * SMALLER + 100].map(Math.round);
export const TILES = {
  xpn: drawing(),
  xpn2: drawing({
    lettering: `${xpn(`transform="translate(13 100) scale(${SMALLER})" `)}${set(2, 703, 504, 330)}`,
    center: place(CENTER),
    rings: RINGS.map((r) => Math.round(r * SMALLER)),
  }),
  homegrown: drawing({
    lettering: `<g text-anchor="middle" letter-spacing="-13">${set("home", 506, 470, 300)}${set("grown", 506, 702, 300)}</g>`,
    center: [512, 512],
  }),
};

// Too small for shadows: a browser tab. The letters wider, one ring.
export const faviconSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}"><rect width="${SIDE}" height="${SIDE}" rx="200" fill="${COLORS.ground}"/><circle cx="${CX}" cy="430" r="380" fill="${COLORS.rings[0]}"/><g transform="translate(512 430) scale(1.27) translate(-512 -${CY})"><path fill="#fff" fill-rule="evenodd" d="${sign()}"/></g></svg>
`;

// Apple's layered icon (Icon Composer's format): plain shapes, colored here,
// which iOS lights and shades itself, each group casting its own shadow. The
// first of a list is in front, and four groups are the most it takes. For its
// tinted icons iOS colors only how light each shape is, so the rings go dark
// enough there for the letters to stand out.
const srgb = (hex) =>
  `srgb:${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(5)).join(",")},1.00000`;
const solid = (hex) => ({ solid: srgb(hex) });
const down = (from, to) => ({
  "linear-gradient": [srgb(from), srgb(to)],
  orientation: { start: { x: 0.4, y: 0 }, stop: { x: 0.5, y: 1 } },
});
const byLook = (light, dark, tinted) => [
  { value: light },
  { appearance: "dark", value: dark },
  ...(tinted ? [{ appearance: "tinted", value: tinted }] : []),
];
const group = (name, layers, shadow) => ({
  name,
  layers,
  shadow,
  specular: true,
  translucency: { enabled: false, value: 0.5 },
});

export const layeredIcon = () => ({
  "fill-specializations": byLook(
    down(mix(COLORS.ground, "#ffffff", 0.08), COLORS.ground),
    down(...NIGHT.ground),
  ),
  groups: [
    group(
      "xpn",
      [
        {
          name: "Letters",
          "image-name": "letters.svg",
          glass: true,
          "fill-specializations": byLook(
            down(...COLORS.face),
            down(...COLORS.face),
            solid("#ffffff"),
          ),
        },
        { name: "Edge", "image-name": "edge.svg", glass: false },
      ],
      { kind: "neutral", opacity: 0.6 },
    ),
    ...RINGS.map((_, i) =>
      group(
        `Ring ${i + 1}`,
        [
          {
            name: `Ring ${i + 1}`,
            "image-name": `ring-${i + 1}.svg`,
            glass: true,
            "fill-specializations": byLook(
              solid(COLORS.rings[i]),
              solid(NIGHT.rings[i]),
              solid(["#1f1f1f", "#383838", "#575757"][i]),
            ),
          },
        ],
        { kind: "layer-color", opacity: 0.5 },
      ),
    ).reverse(),
  ],
  "supported-platforms": { squares: "shared" },
});

const shape = (inside) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 ${SIDE} ${SIDE}">${inside}</svg>\n`;

// Android's themed icon (13 and later), which it colors from the wallpaper.
// 108 units, of which a launcher shows the middle 72.
const monochrome = () => `<?xml version="1.0" encoding="utf-8"?>
<!-- Drawn by tools/app-icon.mjs from station-logo.js: change those, not this. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="1536"
    android:viewportHeight="1536">
    <group
        android:translateX="256"
        android:translateY="256">
        <path
            android:fillColor="#FFFFFFFF"
            android:fillType="evenOdd"
            android:pathData="${sign()}" />
    </group>
</vector>
`;

const RES = "android/app/src/main/res";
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
  "brand/app-icon.svg": drawing(),
  "ios/App/App/AppIcon.icon/icon.json": `${JSON.stringify(layeredIcon(), null, 2)}\n`,
  "ios/App/App/AppIcon.icon/Assets/letters.svg": shape(
    `<path fill="#fff" fill-rule="evenodd" d="${sign(SIDE)}"/>`,
  ),
  "ios/App/App/AppIcon.icon/Assets/edge.svg": shape(
    `<defs><path id="sign" fill-rule="evenodd" d="${sign(SIDE)}"/></defs>${edge()}`,
  ),
  ...Object.fromEntries(
    RINGS.map((r, i) => [
      `ios/App/App/AppIcon.icon/Assets/ring-${i + 1}.svg`,
      shape(`<circle cx="${CX}" cy="${CY}" r="${r}" fill="#fff"/>`),
    ]),
  ),
  [`${RES}/drawable/ic_launcher_monochrome.xml`]: monochrome(),
  ...STATION_ART.text,
  ...Object.assign({}, ...CAR.map(({ text }) => text)),
};

const ROOT = new URL("../", import.meta.url);
// Android 7 has no layers: a whole icon, in its own shape, with a margin.
const oldAndroid = (round) =>
  drawing({ view: around(48) })
    .replace(
      "</defs>",
      `<clipPath id="shape">${round ? '<circle cx="512" cy="512" r="512"/>' : `<rect width="${SIDE}" height="${SIDE}" rx="200"/>`}</clipPath></defs><g clip-path="url(#shape)">`,
    )
    .replace("</svg>", "</g></svg>");

async function draw() {
  const whole = drawing();
  // Android's layers are 108 of which 72 show, so half as big again.
  const [back, front] = ["ground", "letters"].map((layer) => drawing({ layer, view: around(256) }));
  const pictures = [
    ["brand/app-icon-1024.png", whole, 1024],
    ["public/icons/icon-512.png", whole, 512],
    ["public/icons/icon-192.png", whole, 192],
    ["public/icons/apple-touch-icon.png", whole, 180],
    // Browsers that cut the icon to a shape keep the middle 80%.
    ["public/icons/maskable-512.png", drawing({ view: around(72) }), 512],
    ["public/icons/favicon-32.png", faviconSvg(), 32],
    ["store/android/icon-512.png", whole, 512],
    // A picture among pictures, so a photograph's format: a fifth of the size.
    ["public/icons/station-art.jpg", whole, 512],
    [`${RES}/drawable-nodpi/station_art.jpg`, whole, 512],
    [STATION_ART.picture, whole, 512],
    ...CAR.flatMap(({ id, picture }) => [
      [picture, TILES[id], 360],
      [`${RES}/drawable-nodpi/car_${id}.jpg`, TILES[id], 360],
    ]),
    ...Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }).flatMap(
      ([density, x]) => [
        [`${RES}/mipmap-${density}/ic_launcher_background.png`, back, 108 * x],
        [`${RES}/mipmap-${density}/ic_launcher_foreground.png`, front, 108 * x],
        [`${RES}/mipmap-${density}/ic_launcher.png`, oldAndroid(false), 48 * x],
        [`${RES}/mipmap-${density}/ic_launcher_round.png`, oldAndroid(true), 48 * x],
      ],
    ),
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
        svg { display: block; width: ${side}px; height: ${side}px }
      </style>${svg}`,
    );
    await page.evaluate("document.fonts.ready");
    const kind = path.endsWith(".jpg")
      ? { type: "jpeg", quality: 90 }
      : { type: "png", omitBackground: true };
    await write(path, await page.screenshot(kind));
  }
  await browser.close();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await draw();
