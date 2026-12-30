import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast, recordVars, themeTints } from "../art-tint.js";

const css = readFileSync(new URL("../styles/glass.css", import.meta.url), "utf8");
// The last is the phones' block of the player and the tabs.
const [light, dark, block] = [...css.matchAll(/--glass: (\d+)%/g)].map(
  (found) => Number(found[1]) / 100,
);
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

// The worst there can be behind the player: black under a light one, white
// under a dark one.
test("the player's words read through its glass over any picture, on any album's color", () => {
  const steps = [0, 64, 128, 192, 255];
  for (const [theme, share, behind] of [
    ["light", light, 0],
    ["dark", dark, 255],
  ]) {
    for (const r of steps) {
      for (const g of steps) {
        for (const b of steps) {
          const tint = themeTints([r, g, b]);
          const pane = rgb(tint.field[theme]).map((v) => v * share + behind * (1 - share));
          const ratio = contrast(rgb(recordVars(tint)[`--ink-${theme}`]), pane);
          assert.ok(ratio >= 4.5, `${theme}, from ${[r, g, b]}: ${ratio.toFixed(2)}`);
        }
      }
    }
  }
});

// As on a phone: --text 90% strong (styles/layout.css), on the same pane.
test("the tabs' names read on the player's color over any picture", () => {
  const steps = [0, 64, 128, 192, 255];
  for (const [theme, ink, behind] of [
    ["light", "#111111", 0],
    ["dark", "#f0f0ed", 255],
  ]) {
    for (const r of steps) {
      for (const g of steps) {
        for (const b of steps) {
          const field = rgb(themeTints([r, g, b]).field[theme]);
          const pane = field.map((v) => v * block + behind * (1 - block));
          const name = rgb(ink).map((v, at) => v * 0.9 + pane[at] * 0.1);
          const ratio = contrast(name, pane);
          assert.ok(ratio >= 4.5, `${theme}, from ${[r, g, b]}: ${ratio.toFixed(2)}`);
        }
      }
    }
  }
});
