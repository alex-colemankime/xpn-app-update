// The safe-area insets, measured once (and again when the width changes, as
// on rotating the phone) into --fixed-inset-top and --fixed-inset-bottom.
// In Safari the bottom inset changes as its toolbar collapses on scroll;
// sizes worked out from it (the artwork on Listen) would then grow and
// shrink while the listener scrolls. The tab bar keeps the live inset. The
// phone apps have no toolbar, and iOS can give them their insets after the
// page has loaded, so there the artwork goes by the live ones too. What an
// iPhone with a Home button gets instead is in styles/base.css.
import { Capacitor } from "@capacitor/core";

export function fixInsets() {
  if (typeof document === "undefined") return;
  if (Capacitor.getPlatform() === "ios") {
    // The heights of all iPhones with a Home button. No other iPhone, iPad or
    // Mac has a screen of one of them.
    const height = Math.max(screen.width, screen.height);
    document.documentElement.toggleAttribute("data-home-button", [568, 667, 736].includes(height));
  }
  if (Capacitor.isNativePlatform()) return;
  const probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:fixed;visibility:hidden;pointer-events:none;" +
    "padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)";
  document.body.append(probe);
  const root = document.documentElement;
  let width = -1;
  const measure = () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    const { paddingTop, paddingBottom } = getComputedStyle(probe);
    root.style.setProperty("--fixed-inset-top", paddingTop);
    root.style.setProperty("--fixed-inset-bottom", paddingBottom);
  };
  measure();
  window.addEventListener("resize", measure);
}
