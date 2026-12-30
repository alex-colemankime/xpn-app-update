import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GROUNDS,
  artField,
  averageTint,
  contrast,
  dustVars,
  pickTint,
  recordVars,
  themeTints,
  washed,
} from "../art-tint.js";

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const image = (pixels) => Uint8ClampedArray.from(pixels.flatMap((p) => [...p, 255]));

test("artwork color: the one that covers most of it, or none for grey art", () => {
  const mostlyRed = image([...Array(60).fill([200, 40, 40]), ...Array(40).fill([240, 240, 240])]);
  const [r, g, b] = pickTint(mostlyRed);
  assert.ok(r > 150 && g < 80 && b < 80);
  const grey = image([...Array(98).fill([120, 120, 120]), ...Array(2).fill([0, 0, 255])]);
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

test("a song's stage doesn't pass for the last one's: two dark covers with warm lights", () => {
  // Played one after the other, both were the same brown: a violet night sky
  // over a lit city, and a man in black with a sunburst guitar.
  const city = image([
    ...Array(45).fill([43, 35, 56]),
    ...Array(12).fill([214, 140, 72]),
    ...Array(43).fill([18, 16, 24]),
  ]);
  const guitar = image([
    ...Array(82).fill([14, 14, 14]),
    ...Array(8).fill([176, 124, 92]),
    ...Array(4).fill([150, 78, 34]),
    ...Array(6).fill([168, 220, 184]),
  ]);
  const [r, g, b] = pickTint(city);
  assert.ok(b > r && r > g, "the city is its violet sky, not its lamps");
  const [first, second] = [city, guitar].map((art) => themeTints(pickTint(art)).field.dark);
  const apart = Math.max(...rgb(first).map((v, i) => Math.abs(v - rgb(second)[i])));
  assert.ok(apart > 24, `${first} and ${second}`);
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
  // The same check for every show's stored tint, which is never on Listen's
  // stage (the last ground).
  const shows = JSON.parse(readFileSync(new URL("../shows.json", import.meta.url)));
  for (const show of Object.values(shows).filter((s) => s.tint)) {
    for (const g of LIGHT.slice(0, 3))
      assert.ok(contrast(rgb(show.tint.light), rgb(g)) >= 3, show.id);
    for (const g of DARK.slice(0, 3))
      assert.ok(contrast(rgb(show.tint.dark), rgb(g)) >= 3, show.id);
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

test("hearts keep 3:1 on a show's sheet washed in any artwork's color", () => {
  const shows = JSON.parse(readFileSync(new URL("../shows.json", import.meta.url)));
  const tints = [...COVERS.map(themeTints), ...Object.values(shows).map((s) => s.tint)].filter(
    Boolean,
  );
  for (const wash of tints) {
    // As ShowDetail.jsx washes it.
    const light = rgb(washed(wash.light, GROUNDS.light[1], 0.12));
    const dark = rgb(washed(wash.dark, GROUNDS.dark[1], 0.14));
    for (const heart of tints) {
      assert.ok(contrast(rgb(heart.light), light) >= 3, heart.light);
      assert.ok(contrast(rgb(heart.dark), dark) >= 3, heart.dark);
    }
  }
});

test("Listen's color: every cover's own hue, plain to see beside the page", () => {
  for (const [theme, most] of [
    ["light", 2.3],
    ["dark", 1.75],
  ]) {
    const page = rgb(GROUNDS[theme][0]);
    const weights = COVERS.map((cover) => contrast(rgb(artField(cover)[theme]), page));
    assert.ok(Math.min(...weights) > 1.15, `${theme}: ${Math.min(...weights)}`);
    assert.ok(Math.max(...weights) < most, `${theme}: ${Math.max(...weights)}`);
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

test("Listen's color and its dust: the album's name and its heart keep their contrast", () => {
  const others = [
    [],
    [[200, 40, 40]],
    [
      [30, 90, 200],
      [230, 210, 70],
    ],
  ];
  // --muted on the stage (styles/listen.css): the ink, a tenth of it see-through.
  // Small words, so well over the 4.5:1 they need.
  for (const theme of ["light", "dark"]) {
    for (const cover of COVERS) {
      const vars = recordVars(themeTints(cover));
      const [heart, ink] = [vars[`--album-${theme}`], vars[`--ink-${theme}`]].map(rgb);
      const dusts = others.flatMap((colors) => {
        const vars = dustVars(themeTints(cover, ...colors));
        return [vars[`--dust-2-${theme}`], vars[`--dust-3-${theme}`]];
      });
      for (const ground of [artField(cover)[theme], ...dusts]) {
        const muted = ink.map((v, i) => v * 0.9 + rgb(ground)[i] * 0.1);
        assert.ok(contrast(muted, rgb(ground)) >= 6, `${theme}: words on ${ground}`);
        assert.ok(contrast(heart, rgb(ground)) >= 3, `${theme}: a heart on ${ground}`);
      }
    }
  }
});

test("a key that plays: its words read on it, and its shape is plain on Listen's color", () => {
  // styles/buttons.css, .record-key: the album's color at 33%; and 7% of the
  // page's own ink under a pointer (styles/states.css).
  const over = (top, share, ground) => top.map((v, i) => v * share + ground[i] * (1 - share));
  for (const [theme, text] of [
    ["light", "#111111"],
    ["dark", "#f0f0ed"],
  ]) {
    for (const cover of COVERS) {
      const field = rgb(artField(cover)[theme]);
      const vars = recordVars(themeTints(cover));
      const key = over(rgb(vars[`--album-${theme}`]), 0.33, field);
      const pointed = over(rgb(text), 0.07, key);
      assert.ok(
        contrast(rgb(vars[`--ink-${theme}`]), pointed) >= 4.5,
        `${theme}: words on ${cover}`,
      );
      assert.ok(contrast(key, field) >= 1.4, `${theme}: the key on ${cover}`);
    }
  }
});

test("words on an album's color are in that color: nearly black on a light page, light on a dark one", () => {
  const strongest = (c) => c.indexOf(Math.max(...c));
  for (const cover of [
    [200, 40, 40],
    [40, 160, 60],
    [40, 70, 200],
  ]) {
    const vars = recordVars(themeTints(cover));
    const [dark, light] = [rgb(vars["--ink-light"]), rgb(vars["--ink-dark"])];
    assert.deepEqual([dark, light].map(strongest), [cover, cover].map(strongest), `${cover}`);
    assert.ok(Math.max(...dark) < 50 && Math.min(...light) > 190, `${dark} and ${light}`);
  }
  // A grey cover has no color to give, and a show's (shows.json) is only its heart's.
  const [r, g, b] = rgb(recordVars(themeTints([120, 120, 120]))["--ink-light"]);
  assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 3, `${[r, g, b]}`);
  assert.equal(strongest(rgb(recordVars({ light: "#a8302a", dark: "#ef7a70" })["--ink-dark"])), 0);
});

test("a record's second color is the cover's own, or a neighbor of its only one", () => {
  const red = [200, 40, 40];
  const strongest = (c) => c.indexOf(Math.max(...c));
  const second = (first, other) => rgb(recordVars(themeTints(first, other))["--second-light"]);
  // A little blue on a red cover is enough; more of the red isn't another color.
  const withBlue = image([...Array(97).fill(red), ...Array(3).fill([30, 60, 200])]);
  const blue = pickTint(withBlue, pickTint(withBlue));
  assert.equal(strongest(blue), 2, `${blue}`);
  assert.equal(strongest(second(red, blue)), 2);
  assert.equal(
    pickTint(image([...Array(50).fill(red), ...Array(50).fill([230, 90, 60])]), red),
    null,
  );
  // One color only: a neighbor, plainly not the same. Grey stays grey.
  const [album, neighbor] = [rgb(recordVars(themeTints(red))["--album-light"]), second(red)];
  const apart = Math.max(...album.map((v, i) => Math.abs(v - neighbor[i])));
  assert.ok(apart > 40, `${album} and ${neighbor}`);
  const [r, g, b] = second([120, 120, 120]);
  assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 3, `${[r, g, b]}`);
});

test("the dust is in the cover's second and third colors, or in the neighbors of its only one", () => {
  const cover = image([
    ...Array(60).fill([200, 40, 40]),
    ...Array(30).fill([30, 60, 200]),
    ...Array(10).fill([50, 150, 40]),
  ]);
  const first = pickTint(cover);
  const second = pickTint(cover, first);
  const third = pickTint(cover, first, second);
  const strongest = (c) => c.indexOf(Math.max(...c));
  assert.deepEqual([first, second, third].map(strongest), [0, 2, 1]);
  assert.equal(pickTint(cover, first, second, third), null, "it has no fourth");
  const dusts = (...colors) => {
    const vars = dustVars(themeTints(...colors));
    return ["--dust-2-light", "--dust-3-light"].map((name) => rgb(vars[name]));
  };
  assert.deepEqual(dusts(first, second, third).map(strongest), [2, 1]);
  // Never the same color twice.
  for (const colors of [[first], [first, second], [second], [third, first]]) {
    const [a, b] = dusts(...colors);
    const apart = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    assert.ok(apart > 25, `${a} and ${b}`);
  }
});

test("a yellow cover darkens to amber, not olive, and pales to cream, not khaki", () => {
  const [r, g] = rgb(artField([235, 200, 60]).dark);
  assert.ok(r / g > 1.45, `${r}, ${g}`);
  const [red, green] = rgb(artField([240, 230, 60]).light);
  assert.ok(red / green > 1.02, `${red}, ${green}`);
});

test("a muted cover gives its own tone, a grey one a grey: never the accent", () => {
  const fill = (rgb, n = 64) =>
    Uint8ClampedArray.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 255 : rgb[i % 4]));
  // Nearly grey: too muted for pickTint, still a tone.
  const olive = fill([92, 94, 84]);
  assert.equal(pickTint(olive), null);
  assert.deepEqual(averageTint(olive).map(Math.round), [92, 94, 84]);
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
