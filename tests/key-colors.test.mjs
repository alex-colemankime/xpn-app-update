import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrast } from "../art-tint.js";

// The main key's colors, and a key's that plays, read from styles/base.css: the
// theme's own value, or light's where dark has none. (In an artwork's color:
// art-tint.test.mjs.)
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

test("the main key: its words read on it, in both themes", () => {
  for (const theme of ["light", "dark"]) {
    const [key, ink] = ["--key", "--key-ink"].map((n) => token(n, theme));
    // Under a pointer it takes 8% of its ink (styles/states.css).
    const under = key.map((v, i) => v * 0.92 + ink[i] * 0.08);
    for (const ground of [key, under]) {
      assert.ok(contrast(ink, ground) >= 7, `words, ${theme}: ${contrast(ink, ground)}`);
    }
  }
});

test("a key that plays, with no artwork to take its color from: its words and mark read", () => {
  for (const theme of ["light", "dark"]) {
    const [vinyl, label, ink] = ["--vinyl", "--label", "--label-ink"].map((n) => token(n, theme));
    assert.ok(contrast(label, vinyl) >= 4.5, `words, ${theme}: ${contrast(label, vinyl)}`);
    assert.ok(contrast(ink, label) >= 7, `mark, ${theme}: ${contrast(ink, label)}`);
  }
});
