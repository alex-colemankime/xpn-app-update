// Draws WXPN's logo (station-logo.js) for the parts of the phone apps that
// the phone draws itself, in one color for the system to tint:
//   - the iPhone's widget (WXPNWidget, the "Logo" image) and Android's
//     (res/drawable/widget_logo.xml): the whole logo, its w a step lighter;
//   - Android's notification icon (res/drawable/ic_stat_wxpn.xml), which is
//     also the mark on its lock-screen player: "xpn" alone, as on the
//     station's tile in the app, since the whole logo is too small to read
//     there.
// Run it when the logo changes; tests/logo-assets.test.mjs checks that the
// files are what it draws.
//
//   node tools/logo-assets.mjs
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { LOGO_VIEWBOX, LOGO_W, LOGO_XPN } from "../station-logo.js";

const [, , WIDTH, HEIGHT] = LOGO_VIEWBOX.split(" ").map(Number);
/** How strong the w is beside the other letters. */
const W_ALPHA = 0.62;

// A hundredth of a unit is finer than any phone draws it.
const short = (path) => path.replace(/-?\d+\.\d+/g, (n) => String(Number(Number(n).toFixed(2))));
const W = short(LOGO_W);
const XPN = LOGO_XPN.map(short);

const NOTE = "Drawn by tools/logo-assets.mjs from station-logo.js: change those, not this.";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="${LOGO_VIEWBOX}">
<!-- ${NOTE} -->
<path fill="#000" fill-opacity="${W_ALPHA}" d="${W}"/>
${XPN.map((d) => `<path fill="#000" fill-rule="evenodd" d="${d}"/>`).join("\n")}
</svg>
`;

const letter = (path, color, more = "") => `<path
        android:fillColor="${color}"${more}
        android:fillType="evenOdd"
        android:pathData="${path}" />`;

const widgetLogo = `<?xml version="1.0" encoding="utf-8"?>
<!-- WXPN's logo in the home screen widget (res/layout/wxpn_widget.xml), in the
     words' color. ${NOTE} -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="38dp"
    android:height="12dp"
    android:viewportWidth="${WIDTH}"
    android:viewportHeight="${HEIGHT}">
    ${letter(W, "@color/widget_text", `\n        android:fillAlpha="${W_ALPHA}"`)}
    ${XPN.map((d) => letter(d, "@color/widget_text")).join("\n    ")}
</vector>
`;

// "xpn" is 131.4 of the logo's units wide, from 64.2, and the icon 22 of 24
// (Android keeps the outer one clear). Set by eye between the middle of its
// box and of its weight, since only the p reaches below the line.
const ICON = { scale: 0.167, x: -9.7, y: 7.7 };

/** Android's icon as markup, in the text color, for drawings of its screens. */
export const notificationMark = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><g transform="translate(${ICON.x} ${ICON.y}) scale(${ICON.scale})">${XPN.map((d) => `<path d="${d}"/>`).join("")}</g></svg>`;

const notificationIcon = `<?xml version="1.0" encoding="utf-8"?>
<!-- The app's mark wherever Android wants one in a single color, which it
     tints itself: its notifications (capacitor.config.json) and the station's
     (AndroidManifest.xml), the lock-screen player's corner
     (res/values/drawables.xml), the status bar and Android Auto.
     ${NOTE} -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <group
        android:scaleX="${ICON.scale}"
        android:scaleY="${ICON.scale}"
        android:translateX="${ICON.x}"
        android:translateY="${ICON.y}">
        ${XPN.map((d) => letter(d, "#FFFFFFFF").replaceAll("\n        ", "\n            ")).join("\n        ")}
    </group>
</vector>
`;

/** Each file, from the project's folder, and what's in it. */
export const LOGO_FILES = {
  "ios/App/WXPNWidget/Assets.xcassets/Logo.imageset/logo.svg": svg,
  "android/app/src/main/res/drawable/widget_logo.xml": widgetLogo,
  "android/app/src/main/res/drawable/ic_stat_wxpn.xml": notificationIcon,
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  for (const [file, text] of Object.entries(LOGO_FILES)) {
    await writeFile(new URL(`../${file}`, import.meta.url), text);
    console.log(file);
  }
}
