// The first thing a phone shows of the app (tools/launch-screens.py).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const RES = new URL("../android/app/src/main/res/", import.meta.url);

test("Android opens on WXPN's wordmark, not on Android's own robot, the library's default", async () => {
  const styles = await readFile(new URL("values/styles.xml", RES), "utf8");
  const [launch] = styles.match(/name="AppTheme\.NoActionBarLaunch"[\s\S]*?<\/style>/);
  assert.match(launch, /"windowSplashScreenAnimatedIcon">@drawable\/launch_wordmark</);
  // Square, as Android draws it: any other shape would come out stretched.
  for (const theme of ["", "-night"]) {
    const png = await readFile(new URL(`drawable${theme}-nodpi/launch_wordmark.png`, RES));
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), `the ${theme || "light"} one`);
  }
});
