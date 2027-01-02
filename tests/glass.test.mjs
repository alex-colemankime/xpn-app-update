import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast, recordVars, themeTints } from "../art-tint.js";

const css = readFileSync(new URL("../styles/glass.css", import.meta.url), "utf8");
const [light, dark] = [...css.matchAll(/--glass: (\d+)%/g)].map((found) => Number(found[1]) / 100);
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

// The same behind the tabs, whose names are the ink at 92% (.mobile-nav).
test("the tabs' names read through the blur under them, over any picture", () => {
  const base = readFileSync(new URL("../styles/base.css", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../styles/layout.css", import.meta.url), "utf8");
  const all = (text, from) => [...text.matchAll(from)].map((found) => found[1]);
  const shares = all(css, /--foot-tint: (\d+)%/g);
  const papers = all(base, /--paper: (#\w{6});/g);
  const inks = all(base, /--text: (#\w{6});/g);
  const [name] = all(layout, /--muted: color-mix\(in srgb, var\(--text\) (\d+)%, transparent\)/g);
  const mix = (over, under, share) =>
    over.map((v, i) => (v * share + under[i] * (100 - share)) / 100);
  // Under them too, the mini player's own color (.player-glow), at its strongest.
  const glows = all(css, /--glow: ([\d.]+);/g).map((share) => share * 100);
  const steps = [0, 64, 128, 192, 255];
  const colors = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => [r, g, b])));
  for (const [at, theme] of ["light", "dark"].entries()) {
    for (const behind of [0, 255]) {
      const blur = mix(rgb(papers[at]), [behind, behind, behind], shares[at]);
      const panes = colors.map((color) =>
        mix(rgb(themeTints(color).field[theme]), blur, glows[at]),
      );
      for (const pane of [
        blur,
        ...panes,
        // The new mobile nav wash is solid artwork color; the persistent
        // glass lens adds white highlights (up to 16% in dark mode).
        ...colors.map((color) => rgb(themeTints(color).field[theme])),
        ...colors.map((color) =>
          mix([255, 255, 255], rgb(themeTints(color).field[theme]), theme === "dark" ? 16 : 30),
        ),
      ]) {
        const ratio = contrast(mix(rgb(inks[at]), pane, name), pane);
        assert.ok(ratio >= 4.5, `${theme}, over ${behind}: ${ratio.toFixed(2)}`);
      }
    }
  }
});
