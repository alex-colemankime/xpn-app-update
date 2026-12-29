// The album's color: read from its artwork, for a saved heart, the stage on
// Listen and the player bar. A heart's is adjusted per theme so it keeps at
// least 3:1 contrast with the screen behind it (WCAG 1.4.11).
// Black and white artwork gives a grey: never the app's orange, which is for
// actions.

import { useEffect, useState } from "react";

// Backgrounds a heart can sit on, per theme (styles/base.css): the page, a
// surface (sheets, menus), and a raised one (cards). On its album's own color
// it is in that color's stronger shade instead (styles/buttons.css, .saved).
export const GROUNDS = {
  light: ["#f5f5f3", "#ebebe8", "#ffffff"],
  dark: ["#161513", "#23211f", "#2c2a27"],
};
const MIN_CONTRAST = 3.4;

const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const parseHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function luminance([r, g, b]) {
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function toHsl([r, g, b]) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === R
      ? ((G - B) / d + (G < B ? 6 : 0)) / 6
      : max === G
        ? ((B - R) / d + 2) / 6
        : ((R - G) / d + 4) / 6;
  return [h, s, l];
}
function toRgb([h, s, l]) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

// The artwork's own color from RGBA pixels (a small downscale is plenty), or
// null when it has none. Pixels are grouped by hue. What counts most is how
// much of the cover a color covers, then how strong it is, so a wide dusky
// sky beats a few bright lamps. A color in real artwork spreads across
// neighboring hues (a lawn is yellow-green to green), so each hue is scored
// together with its two neighbors, and the winning group's average is the
// color. Given those found already as `besides`, it is the cover's next: the
// strongest at least 50 degrees from each, which can be a smaller part of the
// cover.
const BINS = 24;
const MIN_SHARE = 0.03;
// Skin, wood and lamplight are in most photographs, so they count for half:
// without this, every other cover came out the same brown.
const isWarm = (hue, chroma) => hue > 35 && hue < 85 && chroma < 0.13;
export function pickTint(pixels, ...besides) {
  const taken = besides.map((color) => oklch(color)[2]);
  const weight = new Float64Array(BINS);
  const sums = Array.from({ length: BINS }, () => [0, 0, 0]);
  let counted = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    counted++;
    const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const [lightness, chroma, angle] = oklch(rgb);
    if (chroma < 0.025 || lightness < 0.16) continue; // grey, or black
    if (taken.some((hue) => Math.cos(angle - hue) > 0.64)) continue;
    const hue = ((angle * 180) / Math.PI + 360) % 360;
    const w = Math.sqrt(Math.min(1, chroma / 0.15)) * (isWarm(hue, chroma) ? 0.5 : 1);
    const bin = Math.floor((hue / 360) * BINS) % BINS;
    weight[bin] += w;
    rgb.forEach((v, k) => (sums[bin][k] += v * w));
  }
  const near = (b) => [(b + BINS - 1) % BINS, b, (b + 1) % BINS];
  const total = (b) => near(b).reduce((sum, n) => sum + weight[n], 0);
  let best = 0;
  for (let b = 1; b < BINS; b++) if (total(b) > total(best)) best = b;
  const w = total(best);
  if (!w || w < counted * (taken.length ? MIN_SHARE / 2 : MIN_SHARE)) return null;
  return [0, 1, 2].map((k) => near(best).reduce((sum, n) => sum + sums[n][k], 0) / w);
}

// For artwork with no color of its own (black and white, or nearly): its
// average, a grey as dark or light as the cover, so the heart and the stage
// still take something from it.
const MIDDLE_GREY = [128, 128, 128];
export function averageTint(pixels) {
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    for (let k = 0; k < 3; k++) sum[k] += pixels[i + k];
    n++;
  }
  return n ? sum.map((v) => v / n) : MIDDLE_GREY;
}

// The color for each theme: lightness moved toward contrast, hue kept. A
// colorful cover's saturation is kept lively so the heart still reads as
// that color; a muted or grey one keeps its own, so a cream cover never
// turns peach.
const COLORFUL = 0.4;
export function themeTints(rgb, second = null, third = null) {
  if (!rgb) return null;
  const [h, s0, l0] = toHsl(rgb);
  const colorful = s0 >= COLORFUL;
  const s = Math.max(s0, 0.45);
  // A muted tone is lightened or darkened in OKLCH, which keeps how much
  // color it has; in HSL a darker cream would turn tan.
  const [L0, C, H] = oklch(rgb);
  const at = (l) => (colorful ? toRgb([h, s, l]) : fromOklch([l, C, H]));
  const fit = (grounds, step) => {
    let l = colorful ? l0 : L0;
    for (let i = 0; i < 60; i++) {
      const c = at(l);
      if (grounds.every((g) => contrast(c, parseHex(g)) >= MIN_CONTRAST)) return hex(c);
      l = Math.min(1, Math.max(0, l + step));
    }
    return null;
  };
  const light = fit(GROUNDS.light, -0.02);
  const dark = fit(GROUNDS.dark, 0.02);
  if (!light || !dark) return null;
  return { light, dark, field: artField(rgb), wash: widgetWash(rgb), second, third };
}

// The color behind the song on Listen (styles/listen.css, .now-stage): the
// album's own, as light or dark and as strong as the words on it allow, so
// one song's stage never passes for the next one's. A grey cover gives a
// grey. On a light page the color is dusty, as on a printed sleeve: any fuller
// and pale colors turn to candy.
const FIELD = {
  light: { from: 0.73, to: 0.88, most: 0.055 },
  dark: { from: 0.27, to: 0.34, most: 0.09 },
};
export function artField(rgb) {
  const [lightness, chroma, hue] = oklch(rgb);
  const pale = Math.min(1, Math.max(0, (lightness - 0.3) / 0.5));
  const amber = ambered(hue);
  const at = ({ from, to, most }, h) =>
    hex(shown([from + (to - from) * pale, Math.min(most, chroma), h]));
  return { light: at(FIELD.light, (hue + amber) / 2), dark: at(FIELD.dark, amber) };
}
// Yellow darkens to a muddy olive on a screen, and to amber on anything real:
// a dark color made from one leans to amber, most at 95 degrees and not at all
// 38 to either side. (A dusty pale one leans half as far: it looks green too.)
function ambered(hue) {
  const off = (hue - 1.66) / 0.66;
  return Math.abs(off) < 1 ? hue - 0.42 * Math.cos((off * Math.PI) / 2) ** 2 : hue;
}

// The home screen widget's card (widget.js), washed in the artwork's own
// color, paler than Listen's since it is small and all words: its hue, with
// enough color that one album's card reads differently from the next (not
// the same faint cream for every cover), at the page's lightness or a little
// darker where a screen can't show that much of the hue so light (reds and
// purples), and never so much that text or secondary text loses its contrast
// on it. A cover with next to no color of its own (black and white, a grey)
// leaves the card plain: no color is the honest wash for it. { light, dark }
// as hex, or null.
const WASH = {
  light: {
    paper: GROUNDS.light[0],
    share: 0.5,
    min: 0.026,
    max: 0.06,
    room: -0.045,
    ink: ["#111111", "#5c5c59"],
  },
  dark: {
    paper: GROUNDS.dark[0],
    share: 0.4,
    min: 0.02,
    max: 0.05,
    room: 0.045,
    ink: ["#f0f0ed", "#a2a29f"],
  },
};
const GREY_CHROMA = 0.025;
function widgetWash(rgb) {
  const [, chroma, hue] = oklch(rgb);
  if (chroma < GREY_CHROMA) return null;
  const out = {};
  for (const theme of ["light", "dark"]) {
    const { paper, share, min, max, room, ink } = WASH[theme];
    const L0 = oklch(parseHex(paper))[0];
    const fits = (color) => ink.every((t) => contrast(parseHex(t), color) >= 4.5);
    // The most color up to the target, nearest the page's own lightness.
    let found = null;
    for (let c = Math.min(max, Math.max(min, chroma * share)); c > 0.008 && !found; c -= 0.002) {
      for (let k = 0; k <= 9 && !found; k++) {
        const color = fromOklchExact([L0 + (room * k) / 9, c, hue]);
        if (color && fits(color)) found = color;
      }
    }
    if (!found) return null;
    out[theme] = hex(found);
  }
  return out;
}

// OKLCH from and to sRGB (Björn Ottosson's OKLab).
const toLinear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v) => {
  const c = Math.min(1, Math.max(0, v));
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
};
function oklch(color) {
  const [r, g, b] = color.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}
function linearFromOklch([L, C, H]) {
  const [A, B] = [C * Math.cos(H), C * Math.sin(H)];
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const fromOklch = (lch) => linearFromOklch(lch).map(fromLinear);
// The same hue and lightness with as much of its color as sRGB can show:
// clipping it would shift the hue.
function shown([lightness, chroma, hue]) {
  for (let c = chroma; c > 0; c -= 0.002) {
    const color = fromOklchExact([lightness, c, hue]);
    if (color) return color;
  }
  return fromOklch([lightness, 0, hue]);
}
// Or null when the color is outside sRGB.
function fromOklchExact(lch) {
  const linear = linearFromOklch(lch);
  return linear.every((v) => v >= -1e-4 && v <= 1 + 1e-4) ? linear.map(fromLinear) : null;
}

// A wash: `share` of `color` mixed into `paper` (sRGB), then set back to the
// paper's own lightness, so text and hearts keep their contrast on it. As a
// hex color, worked out here rather than with CSS relative colors, which
// some web views (WebKit) don't recompute when the color changes.
export function washed(color, paper, share) {
  const c0 = parseHex(color);
  const p = parseHex(paper);
  const [, c, h] = oklch(c0.map((v, i) => v * share + p[i] * (1 - share)));
  return hex(fromOklch([oklch(p)[0], c, h]));
}

// A surface washed in each theme, as CSS variables `--{name}-light` and
// `--{name}-dark`: `share` of the tint over the theme's own surface.
export const washVars = (name, tint, [lightShare, darkShare]) => ({
  [`--${name}-light`]: washed(tint.light, GROUNDS.light[1], lightShare),
  [`--${name}-dark`]: washed(tint.dark, GROUNDS.dark[1], darkShare),
});

// The cover's second and third colors, as [chroma, hue]. A cover with fewer
// lends the first one's neighbors on the color wheel, one on either side.
function othersOf(tint, theme) {
  const [, chroma] = oklch(parseHex(tint[theme]));
  const [, , hue] = oklch(parseHex((tint.field || tint)[theme]));
  const own = (color, turn) => (color ? oklch(color).slice(1) : [chroma, hue + turn]);
  const second = own(tint.second, -0.7);
  return [second, own(tint.third, Math.sin(second[1] - hue) > 0 ? -0.7 : 0.7)];
}

// The dust on the album's color (styles/listen.css, .dust): the cover's second
// and third, a little lighter than the color they are on. So Listen live, which
// is darker, stands out more on a light page; on a dark one they are as light
// as the quiet words and the hearts allow.
const DUST = { light: 0.065, dark: 0.09 }; // how much color it has, at most
export function dustVars(tint) {
  const vars = {};
  for (const [theme, most] of Object.entries(DUST)) {
    const [lightness] = oklch(parseHex(tint.field[theme]));
    othersOf(tint, theme).forEach(([chroma, hue], i) => {
      const color = shown([lightness + 0.04, Math.min(most, chroma * 2), hue]);
      vars[`--dust-${i + 2}-${theme}`] = hex(color);
    });
  }
  return vars;
}

// The colors of a key that plays (styles/buttons.css, .record-key), as CSS
// variables for each theme: the album's own, laid thinly over the wash the key
// is on, and the cover's second, for part of the record's grooves. And the ink
// for words on either (styles/listen.css): the album's color again, nearly black
// on a light page and light on a dark one.
const RECORD = { light: 0.45, dark: 0.7 }; // how light they are
const INK = { light: [0.2, 0.04], dark: [0.925, 0.06] }; // and with how much color, at most
export function recordVars(tint) {
  const vars = {};
  const [, , inkHue] = oklch(parseHex((tint.field || tint).dark));
  for (const [theme, lightness] of Object.entries(RECORD)) {
    const [, chroma] = oklch(parseHex(tint[theme]));
    const [, , hue] = oklch(parseHex((tint.field || tint)[theme]));
    const [[chroma2, hue2]] = othersOf(tint, theme);
    vars[`--album-${theme}`] = hex(shown([lightness, Math.min(0.11, chroma), hue]));
    vars[`--second-${theme}`] = hex(shown([lightness, Math.min(0.13, chroma2 * 1.3), hue2]));
    const [inkLightness, most] = INK[theme];
    vars[`--ink-${theme}`] = hex(shown([inkLightness, Math.min(most, chroma), inkHue]));
  }
  return vars;
}

// A surface in the album's colors, with everything on it: Listen's stage, and
// the player bar.
export const stageVars = (tint) => ({
  "--field-light": tint.field.light,
  "--field-dark": tint.field.dark,
  ...dustVars(tint),
  ...recordVars(tint),
});

// Tints by artwork URL, shared by every heart showing the same art.
const cache = new Map();
const RETRY_UNREADABLE_MS = 60_000;
// The tint for an artwork URL: a promise of { light, dark, field, wash, second,
// third }, or null.
export function artTint(url) {
  if (cache.has(url)) return cache.get(url);
  // null: couldn't read it, so try a fresh copy; false: read, no color.
  const result = readTint(url)
    .then((tint) => (tint === null && /^https?:/.test(url) ? readTint(freshUrl(url)) : tint))
    .then((tint) => {
      // Couldn't read it at all (offline, or a server that won't allow it):
      // remembered only for a minute, so it's tried again later without
      // every heart and row re-downloading it meanwhile.
      if (tint === null) setTimeout(() => cache.delete(url), RETRY_UNREADABLE_MS);
      return tint || null;
    });
  cache.set(url, result);
  return result;
}
// The same image at an address the browser hasn't cached: Safari can hand a
// color-reading request the copy already on screen, loaded without
// permission to read it, and the read fails.
const freshUrl = (url) => `${url}${url.includes("?") ? "&" : "?"}tint=1`;
function readTint(url) {
  return new Promise((resolve) => {
    if (typeof Image === "undefined" || typeof document === "undefined") return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous"; // only artwork served with CORS can be read
    img.decoding = "async";
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, size, size);
        const pixels = ctx.getImageData(0, 0, size, size).data;
        const color = pickTint(pixels);
        const second = color && pickTint(pixels, color);
        const third = second && pickTint(pixels, color, second);
        resolve(themeTints(color || averageTint(pixels), second, third) ?? false);
      } catch {
        resolve(null); // couldn't read it: try a fresh copy, then keep the accent
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// { tint, known } for an artwork URL: the tint, or null when the art gives
// no color, and whether that is known yet (false while the art is read).
function useArtTintState(url, preset = null) {
  const [found, setFound] = useState({ url: null, tint: null });
  useEffect(() => {
    if (preset || !url) return;
    let live = true;
    artTint(url).then((tint) => live && setFound({ url, tint }));
    return () => {
      live = false;
    };
  }, [url, preset]);
  if (preset || !url) return { tint: preset || null, known: true };
  return found.url === url ? { tint: found.tint, known: true } : { tint: null, known: false };
}

// { light, dark } for an artwork URL, or a precomputed tint ({ light, dark }
// from the show data); null until known, or when the art gives no color.
export const useArtTint = (url, preset = null) => useArtTintState(url, preset).tint;

// The same, for a surface that keeps its color from one song to the next
// (the stage on Listen, the player bar): while the next song's artwork is
// read, the last one's tint stays, so the surface eases from color to color
// instead of dropping to plain in between.
export function useHeldTint(url) {
  const { tint, known } = useArtTintState(url);
  const [held, setHeld] = useState(null);
  if (known && held !== tint) setHeld(tint);
  return known ? tint : held;
}
