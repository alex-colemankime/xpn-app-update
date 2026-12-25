// The coloring of the app's icon (app-icons.js) that the listener chose in
// Settings. The phone keeps it (ios/App/App/AppIconPlugin.swift,
// android/app/src/main/java/org/xpn/wxpn/AppIconPlugin.kt). iPhone changes
// the icon at once and says so; Android as the listener leaves the app with
// nothing playing.
//
// One coloring is a thank-you to WXPN's members, opened with a code the
// station gives them. The station sets the code from the updates composer,
// and the app gets only its fingerprint (remote-config.js, memberCodes), so
// the code can't be read out of the published file. Once opened it stays
// open on that phone, whatever the code is later. It isn't a sign-in and
// proves nothing: never put anything behind it that matters.

import { Capacitor, registerPlugin } from "@capacitor/core";
import { DEFAULT_ICON, appIcon } from "./app-icons.js";
import { SHOW_SAMPLES } from "./config.js";
import { memberCodes } from "./remote-config.js";
import { createLocalStore, createStore } from "./storage.js";

const AppIcon = registerPlugin("AppIcon");
const onPhone = Capacitor.isNativePlatform();

// A browser can't change the app's icon. The preview shows the choice all
// the same, so the station can see it.
export const ICON_CHOICE = onPhone || SHOW_SAMPLES;

export const iconStore = createStore(DEFAULT_ICON);

/** What the phone has, for when Settings opens. */
export async function readIcon() {
  if (!onPhone) return;
  const { icon } = await AppIcon.get();
  iconStore.set(appIcon(icon).id);
}

/** Resolves once the phone has taken it, and throws if it wouldn't. */
export async function chooseIcon(id) {
  const before = iconStore.getSnapshot();
  iconStore.set(id);
  if (!onPhone) return;
  try {
    await AppIcon.set({ icon: id === DEFAULT_ICON ? "" : id });
  } catch (error) {
    iconStore.set(before);
    throw error;
  }
}

/** Whether this phone's listener has given the members' code. */
export const memberStore = createLocalStore("xpn.member", false, (value) => value === true);

// The preview's code is "GOLD RECORD".
const SAMPLE_CODES = ["726cec429339dd4e097d2fc51e59e81577c6911de851c8c6ceccc8ca9b67526c"];

/** Whether there is a code to give: without one the app doesn't offer it. */
export const memberCodesSet = (codes) => codes.length > 0 || SHOW_SAMPLES;

/** The fingerprint of a code, however it's typed: no spaces, dashes or case.
 *  tools/updates-composer.html makes the same. */
export async function codeFingerprint(code) {
  const plain = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!plain) return "";
  const bytes = new TextEncoder().encode(`wxpn-member:${plain}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Opens the members' icon if the code is right. Resolves to whether it was. */
export async function giveMemberCode(code) {
  const codes = SHOW_SAMPLES
    ? [...SAMPLE_CODES, ...memberCodes.getSnapshot()]
    : memberCodes.getSnapshot();
  const right = codes.includes(await codeFingerprint(code));
  if (right) memberStore.set(true);
  return right;
}
