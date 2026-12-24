// The logo files the phones draw themselves (tools/logo-assets.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { LOGO_FILES } from "../tools/logo-assets.mjs";

test("the phones' own logo files are the station's logo as it is now", async () => {
  for (const [file, drawn] of Object.entries(LOGO_FILES)) {
    const kept = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    assert.equal(kept, drawn, `${file} is out of date: run node tools/logo-assets.mjs`);
  }
});

test("Android's one-color icon stays inside its 24 units, clear of the edge", () => {
  const icon = LOGO_FILES["android/app/src/main/res/drawable/ic_stat_wxpn.xml"];
  const number = (name) => Number(icon.match(new RegExp(`android:${name}="([^"]+)"`))[1]);
  // The logo's paths are only x and y in turn.
  const points = { X: [], Y: [] };
  for (const [, path] of icon.matchAll(/pathData="([^"]+)"/g)) {
    path.match(/-?\d+(\.\d+)?/g).forEach((n, i) => points[i % 2 ? "Y" : "X"].push(Number(n)));
  }
  for (const axis of ["X", "Y"]) {
    const drawn = points[axis].map((n) => n * number(`scale${axis}`) + number(`translate${axis}`));
    const [first, last] = [Math.min(...drawn), Math.max(...drawn)];
    assert.ok(first >= 1 && last <= 23, `${axis} runs from ${first} to ${last}`);
  }
});
