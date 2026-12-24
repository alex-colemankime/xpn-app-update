import { useEffect } from "react";
import {
  Capacitor,
  registerPlugin,
  SystemBars,
  SystemBarsStyle,
  SystemBarType,
} from "@capacitor/core";
import { createLocalStore, useLocalStore } from "../storage.js";

// iPhone's (AppearancePlugin.swift) and Android's (PageColorPlugin.kt). Each
// takes the first word from here as the page being there, and ends the
// launch screen it kept in front until then.
const Appearance = registerPlugin("Appearance");
const PageColor = registerPlugin("PageColor");

// Kept in step with --bg in styles/base.css and the inline script in index.html.
const BACKGROUND = { light: "#f5f5f3", dark: "#111111" };

const appearanceStore = createLocalStore("xpn.appearance", "system", (value) =>
  ["light", "dark", "system"].includes(value) ? value : "system",
);

// In the phone apps the clock, and Android's Back, Home and Recents, follow
// the app's theme, not the phone's, so they stay readable when the two
// differ. (Capacitor's own SystemBars alone: with @capacitor/status-bar as
// well, each put its last style back when the phone turned or the in-app
// browser closed.) Over a video's black the clock is white in either theme.
let clockOnBlack = false;
function setBars() {
  if (!Capacitor.isNativePlatform()) return;
  const dark = document.documentElement.dataset.theme === "dark";
  const set = (style, bar) => SystemBars.setStyle({ style, ...(bar && { bar }) }).catch(() => {});
  set(dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light);
  if (clockOnBlack && !dark) set(SystemBarsStyle.Dark, SystemBarType.StatusBar);
}

// For something black at the top of the screen (WatchPage.jsx): it is behind
// the clock where it has padding there, the phone's safe area. That can
// change when the phone or a tablet turns.
export function useClockOnBlack(ref) {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const check = (behind) => {
      if (behind === clockOnBlack) return;
      clockOnBlack = behind;
      setBars();
    };
    const observer = new ResizeObserver(([{ target }]) =>
      check(parseFloat(getComputedStyle(target).paddingTop) > 0),
    );
    observer.observe(ref.current, { box: "border-box" });
    return () => {
      observer.disconnect();
      check(false);
    };
  }, [ref]);
}

export function useAppearance() {
  const appearance = useLocalStore(appearanceStore);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme = appearance === "system" ? (media.matches ? "dark" : "light") : appearance;
      const root = document.documentElement;
      if (root.dataset.theme !== theme) {
        // A theme changes at once: nothing eases across it for the frame it
        // takes (styles/base.css, data-theme-switch).
        root.dataset.themeSwitch = "";
        root.dataset.theme = theme;
        requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.themeSwitch));
      }
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", BACKGROUND[theme]);
      setBars();
      // Android 14 and older keep the page between two strips of their own,
      // which take its color.
      if (Capacitor.getPlatform() === "android") {
        PageColor.set({ color: BACKGROUND[theme] }).catch(() => {});
      }
    };
    apply();
    media.addEventListener("change", apply);
    // What iOS draws itself (the keyboard, menus) is told the choice, so
    // with "system" it follows the phone.
    if (Capacitor.getPlatform() === "ios") Appearance.set({ appearance }).catch(() => {});
    return () => media.removeEventListener("change", apply);
  }, [appearance]);
  return [appearance, appearanceStore.set];
}
