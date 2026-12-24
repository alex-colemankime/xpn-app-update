import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GROUNDS,
  artField,
  artKey,
  averageTint,
  contrast,
  pickTint,
  themeTints,
  washed,
  widgetVeil,
} from "../art-tint.js";
import { widgetColors } from "../widget.js";

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const image = (pixels) => Uint8ClampedArray.from(pixels.flatMap((p) => [...p, 255]));

test("artwork color: the prominent vivid hue, or none for grey art", () => {
  const mostlyRed = image([...Array(60).fill([200, 40, 40]), ...Array(40).fill([240, 240, 240])]);
  const [r, g, b] = pickTint(mostlyRed);
  assert.ok(r > 150 && g < 80 && b < 80);
  const grey = image([...Array(97).fill([120, 120, 120]), ...Array(3).fill([0, 0, 255])]);
  assert.equal(pickTint(grey), null, "a few blue pixels do not make grey art blue");
  // A color spread over neighboring hues (a lawn, yellow-green to green) is
  // one color, even when no single hue of it is large.
  const lawn = image([
    ...Array(4).fill([110, 140, 20]),
    ...Array(4).fill([80, 140, 30]),
    ...Array(4).fill([50, 140, 40]),
    ...Array(88).fill([235, 235, 235]),
  ]);
  const [lr, lg, lb] = pickTint(lawn);
  assert.ok(lg > lr && lg > lb, "the lawn is green");
  // A muted color that fills a good part of the art (a dusky sky) counts.
  const dusk = image([...Array(12).fill([100, 120, 175]), ...Array(88).fill([245, 245, 245])]);
  const [dr, , db] = pickTint(dusk);
  assert.ok(db > dr, "the sky is blue");
  assert.equal(themeTints(null), null);
});

test("hearts keep 3:1 contrast in both themes, even for pale or dark art", () => {
  const { light: LIGHT, dark: DARK } = GROUNDS;
  for (const art of [
    [250, 240, 120],
    [20, 30, 90],
    [200, 40, 40],
    [80, 200, 200],
  ]) {
    const t = themeTints(art);
    for (const g of LIGHT) assert.ok(contrast(rgb(t.light), rgb(g)) >= 3, `${t.light} on ${g}`);
    for (const g of DARK) assert.ok(contrast(rgb(t.dark), rgb(g)) >= 3, `${t.dark} on ${g}`);
  }
  // The same check for every show's stored tint.
  const shows = JSON.parse(readFileSync(new URL("../shows.json", import.meta.url)));
  for (const show of Object.values(shows).filter((s) => s.tint)) {
    for (const g of LIGHT) assert.ok(contrast(rgb(show.tint.light), rgb(g)) >= 3, show.id);
    for (const g of DARK) assert.ok(contrast(rgb(show.tint.dark), rgb(g)) >= 3, show.id);
  }
});

// Covers in every hue: vivid, dusky, pale and nearly black.
const COVERS = [];
for (let h = 0; h < 360; h += 20) {
  for (const [s, l] of [
    [0.9, 0.5],
    [0.6, 0.35],
    [0.8, 0.75],
    [1, 0.15],
  ]) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const [r, g, b] = [
      [c, x, 0],
      [x, c, 0],
      [0, c, x],
      [0, x, c],
      [x, 0, c],
      [c, 0, x],
    ][Math.floor(h / 60)];
    COVERS.push([r, g, b].map((v) => (v + l - c / 2) * 255));
  }
}

test("hearts keep 3:1 on a player bar or show sheet washed in any artwork's color", () => {
  const shows = JSON.parse(readFileSync(new URL("../shows.json", import.meta.url)));
  const tints = [...COVERS.map(themeTints), ...Object.values(shows).map((s) => s.tint)].filter(
    Boolean,
  );
  // The player bar (26% / 24%, PlayerBar.jsx) and a show's sheet (12% / 14%,
  // ShowDetail.jsx), light / dark.
  const [light, dark] = [GROUNDS.light[1], GROUNDS.dark[1]];
  for (const wash of tints) {
    const onLight = [0.26, 0.12].map((share) => rgb(washed(wash.light, light, share)));
    const onDark = [0.24, 0.14].map((share) => rgb(washed(wash.dark, dark, share)));
    for (const heart of tints) {
      for (const ground of onLight) assert.ok(contrast(rgb(heart.light), ground) >= 3, heart.light);
      for (const ground of onDark) assert.ok(contrast(rgb(heart.dark), ground) >= 3, heart.dark);
    }
  }
});

test("Listen's color: every cover's own hue, at one weight on the page", () => {
  for (const theme of ["light", "dark"]) {
    const page = rgb(GROUNDS[theme][0]);
    const weights = COVERS.map((cover) => contrast(rgb(artField(cover)[theme]), page));
    // Enough to see beside the page, and no cover's much heavier than the next.
    assert.ok(Math.min(...weights) > 1.15, `${theme}: ${Math.min(...weights)}`);
    assert.ok(Math.max(...weights) < 1.45, `${theme}: ${Math.max(...weights)}`);
  }
  const strongest = (c) => c.indexOf(Math.max(...c));
  for (const cover of [
    [200, 40, 40],
    [40, 160, 60],
    [30, 90, 200],
  ]) {
    const { light, dark } = artField(cover);
    assert.equal(strongest(rgb(light)), strongest(cover), `${light} keeps the cover's hue`);
    assert.equal(strongest(rgb(dark)), strongest(cover), `${dark} keeps the cover's hue`);
  }
  // A black and white cover gets a grey, not a color it doesn't have.
  for (const c of Object.values(artField([120, 120, 120]))) {
    const [r, g, b] = rgb(c);
    assert.ok(r === g && g === b, `${c} is grey`);
  }
});

test("Listen's color: the album's name and any heart keep their contrast on it", () => {
  const shows = JSON.parse(readFileSync(new URL("../shows.json", import.meta.url)));
  const hearts = [...COVERS.map(themeTints), ...Object.values(shows).map((s) => s.tint)].filter(
    Boolean,
  );
  // --muted, styles/base.css.
  for (const [theme, muted] of [
    ["light", "#5c5c59"],
    ["dark", "#a2a29f"],
  ]) {
    for (const cover of COVERS) {
      const field = artField(cover)[theme];
      assert.ok(contrast(rgb(muted), rgb(field)) >= 4.5, `${theme}: words on ${field}`);
      for (const heart of hearts) {
        assert.ok(contrast(rgb(heart[theme]), rgb(field)) >= 3, `${heart[theme]} on ${field}`);
      }
    }
  }
});

test("Listen live in an album's color: it leads, and its words and mark read, on any cover", () => {
  const mixed = (a, b, share) => a.map((v, i) => v + (b[i] - v) * share);
  for (const theme of ["light", "dark"]) {
    for (const cover of COVERS) {
      const [key, ink, mark] = ["key", "ink", "mark"].map((part) =>
        rgb(artKey(cover)[theme][part]),
      );
      // As it is, and under a pointer (styles/states.css).
      for (const ground of [key, mixed(key, ink, 0.08)]) {
        assert.ok(contrast(ink, ground) >= 7, `${theme}: words on ${cover}`);
        assert.ok(contrast(mark, ground) >= 4.5, `${theme}: play mark on ${cover}`);
      }
      const field = rgb(artField(cover)[theme]);
      assert.ok(contrast(key, field) >= 7, `${theme}: the key on ${cover}`);
    }
    // In a grey cover's, no color it doesn't have.
    for (const c of Object.values(artKey([120, 120, 120])[theme])) {
      const [r, g, b] = rgb(c);
      assert.ok(r === g && g === b, `${c} is grey`);
    }
  }
});

test("a muted cover gives its own tone, a grey one a grey: never the accent", () => {
  const fill = (rgb, n = 64) =>
    Uint8ClampedArray.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 255 : rgb[i % 4]));
  // Dusky olive: too muted for pickTint, still a tone.
  const olive = fill([92, 96, 78]);
  assert.equal(pickTint(olive), null);
  assert.ok(averageTint(olive));
  // A black and white photo: a grey heart, with contrast in both themes.
  const grey = themeTints(averageTint(fill([120, 120, 120])));
  for (const c of [grey.light, grey.dark]) {
    const [r, g, b] = rgb(c);
    assert.ok(r === g && g === b, `${c} is grey`);
  }
  for (const g of GROUNDS.light) assert.ok(contrast(rgb(grey.light), rgb(g)) >= 3);
  for (const g of GROUNDS.dark) assert.ok(contrast(rgb(grey.dark), rgb(g)) >= 3);
  // Only black and white (a line drawing): still a grey.
  assert.ok(themeTints(averageTint(fill([0, 0, 0]))));
  // A cream cover stays a quiet cream-grey, not a peach.
  const cream = themeTints([219, 204, 186]);
  const sat = (c) => {
    const [r, g, b] = rgb(c);
    return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  };
  assert.ok(sat(cream.light) < 0.2, `${cream.light} stays muted`);
});

test("the iPhone's larger widgets: white words read on any cover, and a dark one stays lively", () => {
  const SIDE = 24;
  const cover = (at) =>
    image(Array.from({ length: SIDE * SIDE }, (_, i) => at(i % SIDE, Math.floor(i / SIDE))));
  const washOf = (pixels) => themeTints(pickTint(pixels) || averageTint(pixels)).wash?.dark;
  const veilOf = (pixels) => widgetVeil(pixels, washOf(pixels));
  const plain = (color) => cover(() => color);
  const white = [255, 255, 255];
  for (const color of [...COVERS, white, [0, 0, 0], [128, 128, 128], [240, 228, 205]]) {
    const pixels = plain(color);
    const deep = rgb(washOf(pixels) || "#1b1b1b"); // Color.shade in WXPNWidget.swift
    // As the phone draws it: the cover's color half as strong again, the dark
    // wash over it, and words in white at 72%.
    const grey = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
    const share = veilOf(pixels);
    const ground = color.map((v, i) => {
      const lively = Math.min(255, Math.max(0, grey + (v - grey) * 1.5));
      return lively * (1 - share) + deep[i] * share;
    });
    const word = ground.map((v) => v * 0.28 + 255 * 0.72);
    assert.ok(contrast(word, ground) >= 4.5, `${color} at ${share}: ${contrast(word, ground)}`);
  }
  assert.equal(veilOf(plain([20, 30, 70])), 0.42);
  // Its lightest part counts, but not an edge the widget cuts off.
  const navy = (light) => cover((x, y) => (light(x, y) ? white : [20, 30, 70]));
  assert.ok(veilOf(navy((x) => x > 11)) > 0.6);
  assert.equal(veilOf(navy((x, y) => x < 4 || y < 4)), 0.42);
  // A cover the app couldn't read gets what a white one needs.
  assert.equal(widgetColors(null).veil, veilOf(plain(white)));
});
