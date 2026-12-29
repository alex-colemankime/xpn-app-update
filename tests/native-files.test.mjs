import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path, as = "utf8") => readFileSync(new URL(`../${path}`, import.meta.url), as);

test("the iPhone app's privacy file declares the data the store answers do", () => {
  const answers = JSON.parse(read("fastlane/app_privacy_details.json")).map((d) => d.category);
  const declared = read("ios/App/App/PrivacyInfo.xcprivacy").matchAll(
    /<string>NSPrivacyCollectedDataType([A-Z]\w+)<\/string>/g,
  );
  const names = [...declared].map(([, name]) => name).filter((n) => !n.startsWith("Purpose"));
  const plain = (name) => name.replaceAll("_", "").toLowerCase();
  assert.deepEqual(names.map(plain).sort(), answers.map(plain).sort());
});

test("Android opens on the station's logo, not its own robot (the library's default)", () => {
  const res = "android/app/src/main/res";
  const [launch] = read(`${res}/values/styles.xml`).match(
    /name="AppTheme\.NoActionBarLaunch"[\s\S]*?<\/style>/,
  );
  assert.match(launch, /"windowSplashScreenAnimatedIcon">@drawable\/launch_wordmark</);
  // Square, as Android draws it: any other shape would come out stretched.
  for (const theme of ["", "-night"]) {
    const png = read(`${res}/drawable${theme}-nodpi/launch_wordmark.png`, null);
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), `the ${theme || "light"} one`);
  }
});

test("the iPhone draws its launch screen: one that needs over 25 MB is black instead", () => {
  const assets = "ios/App/App/Assets.xcassets";
  const { images } = JSON.parse(read(`${assets}/Splash.imageset/Contents.json`));
  assert.equal(images.length, 2, "light and dark");
  for (const { filename } of images) {
    const png = read(`${assets}/Splash.imageset/${filename}`, null);
    assert.ok(png.readUInt32BE(16) * png.readUInt32BE(20) * 4 < 25e6, filename);
  }
});

test("the phones' own page color is the app's", () => {
  const paper = [...read("styles/base.css").matchAll(/--paper: (#\w+);/g)].map(([, c]) => c);
  const phone = ["values", "values-night"].map(
    (v) => read(`android/app/src/main/res/${v}/colors.xml`).match(/"wxpn_page">(#\w+)</)[1],
  );
  const { colors } = JSON.parse(read("ios/App/App/Assets.xcassets/Page.colorset/Contents.json"));
  assert.deepEqual(
    phone.map((c) => c.toLowerCase()),
    paper,
  );
  assert.deepEqual(
    colors.map(({ color: { components: c } }) =>
      `#${[c.red, c.green, c.blue].map((v) => v.slice(2)).join("")}`.toLowerCase(),
    ),
    paper,
  );
});

test("the iPhone's own alarm has the two parts iOS needs, and never says are missing", () => {
  // Without the first no alarm can be set; without the second it rings over
  // an unlocked phone with nothing to press.
  assert.match(
    read("ios/App/App/Info.plist"),
    /<key>NSAlarmKitUsageDescription<\/key>\s*<string>[^<]+/,
  );
  const [bundle] = read("ios/App/WXPNWidget/WXPNWidget.swift").match(/@main[\s\S]*?\n}/);
  assert.match(bundle, /RadioAlarmActivity\(\)/);
});
