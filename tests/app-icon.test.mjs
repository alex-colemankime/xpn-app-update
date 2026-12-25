// The app's icon in every coloring (app-icons.js), and the files the phones
// need for each (tools/app-icon.mjs).
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import {
  APP_ICONS,
  DEFAULT_ICON,
  LABEL,
  LOGO_AT,
  RECORD,
  SIDE,
  atNight,
  logoColor,
} from "../app-icons.js";
import { LOGO_W, LOGO_XPN } from "../station-logo.js";
import { TEXT_FILES, androidName, iosName, layeredIcon } from "../tools/app-icon.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const light = (hex) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

test("the icon's files are the ones the tool makes from the drawing", async () => {
  for (const [path, text] of Object.entries(TEXT_FILES)) {
    assert.equal(await read(path), text, `${path}: run node tools/app-icon.mjs`);
  }
});

test("Android's circle keeps every letter whole, on the vinyl", () => {
  // The circle every launcher leaves alone: 66 of the 72 units it shows.
  const kept = ((SIDE / 2) * 66) / 72;
  for (const path of [LOGO_W, ...LOGO_XPN]) {
    for (const [, x, y] of path.matchAll(/(-?[\d.]+(?:e-?\d+)?),(-?[\d.]+(?:e-?\d+)?)/g)) {
      const across = x * LOGO_AT.scale + LOGO_AT.x;
      const down = y * LOGO_AT.scale + LOGO_AT.y;
      assert.ok(Math.hypot(across - SIDE / 2, down - SIDE / 2) < kept);
      const out = Math.hypot(across - RECORD.x, down - RECORD.y);
      assert.ok(out < RECORD.r - 10 && out > LABEL.several[0] + 25);
    }
  }
});

test("the logo stands out in every coloring, day and night, light on it or not", () => {
  for (const icon of APP_ICONS) {
    for (const look of [icon, atNight(icon)]) {
      const on = (part) => contrast(logoColor(icon), look[part]);
      assert.ok(on("vinyl") >= 4, `${icon.id}: the logo on the vinyl`);
      assert.ok(on("shine") >= 3, `${icon.id}: the logo on the light`);
      assert.ok(contrast(look.vinyl, look.ground) >= 1.4, `${icon.id}: the record's edge`);
    }
  }
});

test("iPhone: each coloring is in Xcode's project, with at most four groups", async () => {
  const project = await read("ios/App/App.xcodeproj/project.pbxproj");
  const others = APP_ICONS.filter(({ id }) => id !== DEFAULT_ICON).map(iosName);
  const listed = [...project.matchAll(/ALTERNATE_APPICON_NAMES = "(.*)";/g)].map(([, n]) => n);
  assert.deepEqual(listed, [others.join(" "), others.join(" ")], "Debug and Release");
  for (const icon of APP_ICONS) {
    assert.ok(project.includes(`/* ${iosName(icon)}.icon in Resources */,`), icon.id);
    const { groups } = layeredIcon(icon);
    assert.ok(groups.length <= 4);
    for (const layer of groups.flatMap(({ layers }) => layers)) {
      await access(
        new URL(
          `../ios/App/App/${iosName(icon)}.icon/Assets/${layer["image-name"]}`,
          import.meta.url,
        ),
      );
    }
  }
});

test("Android: one way into the app for each coloring, and only the first is on", async () => {
  const manifest = await read("android/app/src/main/AndroidManifest.xml");
  const aliases = [...manifest.matchAll(/<activity-alias([\s\S]*?)<\/activity-alias>/g)].map(
    ([, alias]) => alias,
  );
  assert.equal(manifest.match(/category\.LAUNCHER/g).length, APP_ICONS.length);
  assert.equal(aliases.length, APP_ICONS.length);
  APP_ICONS.forEach((icon, i) => {
    assert.ok(aliases[i].includes(`android:name=".Icon_${icon.id}"`), icon.id);
    assert.ok(aliases[i].includes(`android:enabled="${icon.id === DEFAULT_ICON}"`), icon.id);
    assert.ok(aliases[i].includes(`"@mipmap/${androidName(icon)}"`), icon.id);
    assert.ok(aliases[i].includes("category.LAUNCHER"), icon.id);
  });
  const plugin = await read("android/app/src/main/java/org/xpn/wxpn/AppIconPlugin.kt");
  const [, ids] = /val ICONS = listOf\(([^)]*)\)/.exec(plugin);
  assert.deepEqual(
    [...ids.matchAll(/"(\w+)"/g)].map(([, id]) => id),
    APP_ICONS.map(({ id }) => id),
  );
});
