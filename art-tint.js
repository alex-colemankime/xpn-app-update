// A saved heart takes its color from the item's artwork: the artwork's most
// prominent vivid color, adjusted per theme so the heart keeps at least 3:1
// contrast with the screen behind it (WCAG 1.4.11). Muted artwork gives its
// own muted tone, and black and white artwork a grey: never the app's
// orange, which is for actions.

import { useEffect, useState } from "react";

// Backgrounds a heart can sit on, per theme (styles/base.css): the page, a
// surface (sheets, menus), a raised one (the player bar, cards), and the
// album's color on Listen (artField, below), by its lightness.
export const GROUNDS = {
  light: ["#f5f5f3", "#ebebe8", "#ffffff", "#d7d7d7"],
  dark: ["#111111", "#1d1d1d", "#262626", "#2e2e2e"],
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

// The artwork's prominent vivid color from RGBA pixels (a small downscale is
// plenty), or null when it has none. Pixels are grouped by hue, weighted by
// how vivid they are. A color in real artwork spreads across neighboring
// hues (a lawn is yellow-green to green), so each hue is scored together
// with its two neighbors, and the winning group's average is the color.
// It counts when it carries enough vivid weight, or covers enough of the
// artwork even if muted (a dusky blue sky); a few vivid pixels in grey art
// are neither.
const BINS = 24;
const MIN_WEIGHT = 0.04;
const MIN_SHARE = 0.08;
export function pickTint(pixels) {
  const weight = new Float64Array(BINS);
  const count = new Float64Array(BINS);
  const sums = Array.from({ length: BINS }, () => [0, 0, 0]);
  let counted = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const [h, s, l] = toHsl(rgb);
    counted++;
    if (s < 0.18 || l < 0.12 || l > 0.92) continue;
    const w = s * (1 - Math.abs(l - 0.5) * 1.4);
    const bin = Math.floor(h * BINS) % BINS;
    weight[bin] += w;
    count[bin]++;
    sums[bin][0] += rgb[0] * w;
    sums[bin][1] += rgb[1] * w;
    sums[bin][2] += rgb[2] * w;
  }
  if (!counted) return null;
  const near = (b) => [(b + BINS - 1) % BINS, b, (b + 1) % BINS];
  const total = (list, b) => near(b).reduce((sum, n) => sum + list[n], 0);
  let best = 0;
  for (let b = 1; b < BINS; b++) if (total(weight, b) > total(weight, best)) best = b;
  const w = total(weight, best);
  if (!w || (w < counted * MIN_WEIGHT && total(count, best) < counted * MIN_SHARE)) return null;
  return [0, 1, 2].map((k) => near(best).reduce((sum, n) => sum + sums[n][k], 0) / w);
}

// For artwork with no vivid color of its own (a muted or black and white
// cover): its overall tone, the average of its mid-tone pixels (a grey, for
// grey art), so the heart and page still take a little of the cover. Art
// that is only black and white gives a middle grey.
const MIDDLE_GREY = [128, 128, 128];
export function averageTint(pixels) {
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const [, , l] = toHsl(rgb);
    if (l < 0.12 || l > 0.92) continue;
    sum[0] += rgb[0];
    sum[1] += rgb[1];
    sum[2] += rgb[2];
    n++;
  }
  return n ? sum.map((v) => v / n) : MIDDLE_GREY;
}

// The color for each theme: lightness moved toward contrast, hue kept. A
// colorful cover's saturation is kept lively so the heart still reads as
// that color; a muted or grey one keeps its own, so a cream cover never
// turns peach.
const COLORFUL = 0.4;
export function themeTints(rgb) {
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
  return { light, dark, field: artField(rgb), key: artKey(rgb), wash: widgetWash(rgb) };
}

// The color behind the song on Listen (styles/listen.css, .now-stage): the
// album's own hue, at one lightness for each theme and never strong, so
// every cover's weighs the same on the page. A grey cover gives a grey. The
// song's name, artist and keys sit on it: at this lightness secondary text
// keeps 4.5:1 on every hue, and a screen can show every hue, so none is
// clipped into another. Yellow that pale turns khaki, so on a light page
// yellows are a little lighter and fuller, easing off either side.
const FIELD_SHARE = 0.6;
const FIELD = {
  light: { lightness: 0.88, most: 0.055, yellow: 0.03 },
  dark: { lightness: 0.3, most: 0.05, yellow: 0 },
};
const YELLOW = (105 * Math.PI) / 180;
export function artField(rgb) {
  const [, chroma, hue] = oklch(rgb);
  const near = Math.abs(((hue - YELLOW + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  const at = ({ lightness, most, yellow }) => {
    const lift = yellow * Math.max(0, Math.cos(2 * Math.min(near, Math.PI / 4)));
    return hex(fromOklch([lightness + lift, Math.min(most + lift, chroma * FIELD_SHARE), hue]));
  };
  return { light: at(FIELD.light), dark: at(FIELD.dark) };
}

// The main key over an artwork's color (Listen live on that field, play in
// the player bar, an episode's on its show's sheet): in the same hue, very
// dark on a light page and very pale on a dark one, so it leads as the plain
// key does (--key, styles/base.css) and nothing about it is quite black or
// white. Its words keep only a trace of the hue; its play mark is plainly
// that color. Each is a lightness and the most color it takes.
const KEY = {
  light: { key: [0.305, 0.036], ink: [0.96, 0.017] },
  dark: { key: [0.915, 0.03], ink: [0.27, 0.035], mark: [0.36, 0.047] },
};
export function artKey(rgb) {
  const [, chroma, hue] = oklch(rgb);
  const at = ([lightness, most]) =>
    hex(fromOklch([lightness, Math.min(most, chroma * FIELD_SHARE), hue]));
  const { light, dark } = KEY;
  return {
    light: { key: at(light.key), ink: at(light.ink), mark: artField(rgb).light },
    dark: { key: at(dark.key), ink: at(dark.ink), mark: at(dark.mark) },
  };
}
// Its colors as CSS variables (styles/layout.css). A tint from the show data
// (shows.json) is only the heart's colors: the key takes its hue from them.
export function keyVars(tint) {
  const { light, dark } = tint.key || artKey(parseHex(tint.light));
  return {
    "--key-light": light.key,
    "--key-ink-light": light.ink,
    "--key-mark-light": light.mark,
    "--key-dark": dark.key,
    "--key-ink-dark": dark.ink,
    "--key-mark-dark": dark.mark,
  };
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

// `share` of one color over another.
const over = (top, ground, share) => ground.map((v, i) => v + (top[i] - v) * share);

// How strongly that dark wash (or near black, for a cover without one) lies
// over the cover on the iPhone's larger widgets (WXPNWidget.swift), where the
// cover is blurred behind white words, some of them faded: lightly over a dark
// cover, and over a pale one enough that they keep 4.5:1 on its lightest part.
// Takes the cover's pixels, a square of them; gives a share, 0 to 1.
const VEIL = { least: 0.42, ink: 0.72, plain: "#1b1b1b", saturation: 1.5 };
export function widgetVeil(pixels, wash) {
  // What the blur leaves, about a sixth of the cover to a color, and only the
  // middle of it: the widget cuts off the rest.
  const side = Math.sqrt(pixels.length / 4);
  const sums = Array.from({ length: 16 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < side * side; i++) {
    const [x, y] = [i % side, Math.floor(i / side)].map((at) => Math.floor((at * 6) / side) - 1);
    if (x < 0 || x > 3 || y < 0 || y > 3) continue;
    const sum = sums[y * 4 + x];
    for (let k = 0; k < 3; k++) sum[k] += pixels[i * 4 + k];
    sum[3]++;
  }
  const colors = sums.map(([r, g, b, n]) => {
    const color = [r / n, g / n, b / n];
    const grey = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
    return color.map((v) => Math.min(255, Math.max(0, grey + (v - grey) * VEIL.saturation)));
  });
  const deep = parseHex(wash || VEIL.plain);
  const reads = (ground) => contrast(over([255, 255, 255], ground, VEIL.ink), ground) >= 4.5;
  let share = VEIL.least;
  while (share < 1 && !colors.every((color) => reads(over(deep, color, share)))) share += 0.01;
  return Math.round(share * 100) / 100;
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
// Or null when the color is outside sRGB (rather than clipped, which would
// shift its hue).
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
  const [, c, h] = oklch(over(c0, p, share));
  return hex(fromOklch([oklch(p)[0], c, h]));
}

// A surface washed in each theme, as CSS variables `--{name}-light` and
// `--{name}-dark`: `share` of the tint over the theme's own surface.
export const washVars = (name, tint, [lightShare, darkShare]) => ({
  [`--${name}-light`]: washed(tint.light, GROUNDS.light[1], lightShare),
  [`--${name}-dark`]: washed(tint.dark, GROUNDS.dark[1], darkShare),
});

// Tints by artwork URL, shared by every heart showing the same art.
const cache = new Map();
const RETRY_UNREADABLE_MS = 60_000;
function sample(url) {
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
        const tint = themeTints(pickTint(pixels) || averageTint(pixels));
        resolve(tint ? { ...tint, veil: widgetVeil(pixels, tint.wash?.dark) } : false);
      } catch {
        resolve(null); // couldn't read it: try a fresh copy, then keep the accent
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// The tint for an artwork URL, outside React (the home screen widget): a
// promise of { light, dark, field, key, wash, veil } or null.
export const artTint = (url) => sample(url);

// { tint, known } for an artwork URL: the tint, or null when the art gives
// no color, and whether that is known yet (false while the art is read).
function useArtTintState(url, preset = null) {
  const [found, setFound] = useState({ url: null, tint: null });
  useEffect(() => {
    if (preset || !url) return;
    let live = true;
    sample(url).then((tint) => live && setFound({ url, tint }));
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
