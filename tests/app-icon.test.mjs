import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CENTER, RINGS, TEXT_FILES, layeredIcon, sign } from "../tools/app-icon.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the icon's drawings are the ones the tool makes from the logo", async () => {
  for (const [path, text] of Object.entries(TEXT_FILES)) {
    assert.equal(await read(path), text, `${path}: run node tools/app-icon.mjs`);
  }
});

test("the letters stand on a mast that leaves by the bottom of the icon", () => {
  const points = [...sign().matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => [+x, +y]);
  const across = points.map(([x]) => x);
  const down = points.map(([, y]) => y);
  // As far from the left as from the right, and clear of a launcher's cut.
  assert.ok(Math.abs(Math.min(...across) + Math.max(...across) - 1024) < 1);
  assert.ok(Math.min(...across) > 140);
  // Past the edge of Android's layers too, which reach 1280.
  assert.ok(Math.max(...down) > 1280);
  // Only the p goes down there: everything else ends on the letters' line.
  const mast = points.filter(([, y]) => y > 640).map(([x]) => x);
  assert.ok(Math.max(...mast) - Math.min(...mast) < 100);
});

test("Android's circle keeps every letter whole", () => {
  const letters = [...sign().matchAll(/(-?[\d.]+),(-?[\d.]+)/g)]
    .map(([, x, y]) => [+x - 512, +y - 512])
    .filter(([, y]) => y < 100);
  // 66 of the 72 a launcher shows are safe (developer.android.com, adaptive icons).
  const safe = 512 * (66 / 72);
  assert.ok(Math.max(...letters.map(([x, y]) => Math.hypot(x, y))) < safe);
});

test("no ring only grazes the icon's edge", () => {
  const [x, y] = CENTER;
  for (const r of RINGS) {
    for (const edge of [x, 1024 - x, y, 1024 - y]) assert.ok(Math.abs(edge - r) > 20, `ring ${r}`);
  }
});

test("Apple's layered icon names files that exist, in at most four groups", () => {
  const icon = layeredIcon();
  assert.ok(icon.groups.length <= 4);
  for (const { layers } of icon.groups) {
    for (const layer of layers) {
      assert.ok(TEXT_FILES[`ios/App/App/AppIcon.icon/Assets/${layer["image-name"]}`]);
    }
  }
});
