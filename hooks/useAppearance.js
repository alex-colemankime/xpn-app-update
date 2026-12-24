import { useEffect } from "react";
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { createLocalStore, useLocalStore } from "../storage.js";

const PageColor = registerPlugin("PageColor"); // Android's (PageColorPlugin.kt)

// Kept in step with --bg in styles/base.css and the inline script in index.html.
const BACKGROUND = { light: "#f5f5f3", dark: "#111111" };

const appearanceStore = createLocalStore("xpn.appearance", "system", (value) =>
  ["light", "dark", "system"].includes(value) ? value : "system",
);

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
      // In the phone apps the clock, and Android's Back, Home and Recents,
      // follow the app's theme, not the phone's, so they stay readable when
      // the two differ. (Capacitor's own SystemBars alone: with
      // @capacitor/status-bar as well, each put its last style back when the
      // phone turned or the in-app browser closed.)
      if (Capacitor.isNativePlatform()) {
        const style = theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
        SystemBars.setStyle({ style }).catch(() => {});
      }
      // Android 14 and older keep the page between two strips of their own,
      // which take its color.
      if (Capacitor.getPlatform() === "android") {
        PageColor.set({ color: BACKGROUND[theme] }).catch(() => {});
      }
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [appearance]);
  return [appearance, appearanceStore.set];
}
