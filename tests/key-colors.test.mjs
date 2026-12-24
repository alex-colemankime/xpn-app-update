import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { artField, contrast } from "../art-tint.js";

// The main key's colors, read from styles/base.css: the theme's own value,
// or light's where dark has none.
const css = readFileSync(new URL("../styles/base.css", import.meta.url), "utf8");
const tokens = (theme) =>
  css.match(new RegExp(`\\[data-theme="${theme}"\\] \\{(.*?)\\n\\}`, "s"))[1];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function token(name, theme) {
  const from = (block) => block.match(new RegExp(`\\s${name}: ([^;]+);`))?.[1];
  const value = from(tokens(theme)) ?? from(tokens("light"));
  const other = value.match(/^var\((.+)\)$/)?.[1];
  return other ? token(other, theme) : rgb(value);
}

test("the main key: its words and its orange mark read on it, in both themes", () => {
  for (const theme of ["light", "dark"]) {
    const [key, ink, line] = ["--key", "--key-ink", "--key-line"].map((n) => token(n, theme));
    // Under a pointer it takes 8% of its ink (styles/states.css).
    const under = key.map((v, i) => v * 0.92 + ink[i] * 0.08);
    for (const ground of [key, under]) {
      assert.ok(contrast(ink, ground) >= 7, `words, ${theme}: ${contrast(ink, ground)}`);
      assert.ok(contrast(line, ground) >= 3, `mark, ${theme}: ${contrast(line, ground)}`);
    }
  }
});

test("the main key stands out on every album's color", () => {
  for (const cover of [
    [200, 40, 40],
    [250, 240, 120],
    [20, 30, 90],
    [80, 200, 200],
    [128, 128, 128],
  ]) {
    const field = artField(cover);
    for (const theme of ["light", "dark"]) {
      const ratio = contrast(token("--key", theme), rgb(field[theme]));
      assert.ok(ratio >= 7, `${theme}, on ${field[theme]}: ${ratio}`);
    }
  }
});
