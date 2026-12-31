import { useEffect } from "react";
import { reduced } from "../motion.js";
import { tap } from "../haptics.js";

// The glass lens that goes from tab to tab, as on an iPhone's own tab bar: it
// rises over the tab left, stretches on its way, settles on the one chosen and
// melts away. A finger that slides along the tabs holds it, and letting go
// picks the tab under it. What it passes over is a little larger, as under a
// real one. Only transforms and opacity move, so an older phone keeps up while
// the screen changes under it; reduced motion has none of it.
// (Apple's own bends the page behind it. No iPhone lets a web view do that:
// bugs.webkit.org, 245510.)

const SLIDE_MS = 560;
const MAGNIFY = 1.18; // as the chosen tab's glyph is (styles/layout.css)
const SLOP = 10; // px along the tabs before a finger holds it
const OUT = "cubic-bezier(0.3, 0.7, 0.2, 1)";

const tabsOf = (nav) => [...nav.querySelectorAll("button")];
const placeOf = (tab) => tab.offsetLeft;
const pose = (x, sx = 1, sy = 1) => `translateX(${x}px) scale(${sx}, ${sy})`;

// From tab `from` (-1: from none, it only blooms) to tab `to`.
export function slideLens(nav, from, to) {
  const lens = nav?.querySelector(".tab-lens");
  if (!lens?.animate || reduced() || from === to || nav.dataset.held) return;
  const tabs = tabsOf(nav);
  const b = placeOf(tabs[to]);
  const a = from < 0 ? b : placeOf(tabs[from]);
  const far = Math.min(1, Math.abs(to - from) / 3);
  lens.getAnimations().forEach((animation) => animation.cancel());
  lens.animate(
    [
      { transform: pose(a, 0.7, 0.7), opacity: 0, easing: "ease-out" },
      { transform: pose(a), opacity: 1, offset: 0.16, easing: "cubic-bezier(0.5, 0, 0.7, 0.6)" },
      { transform: pose((a + b) / 2, 1.14 + 0.2 * far, 0.94), offset: 0.38, easing: OUT },
      { transform: pose(b, 0.95, 1.05), offset: 0.66, easing: "ease-in-out" },
      { transform: pose(b), opacity: 1, offset: 0.8, easing: "ease-in" },
      { transform: pose(b, 1.04, 1.04), opacity: 0 },
    ],
    { duration: SLIDE_MS },
  );
  // The tabs between, as it goes over them.
  if (from < 0) return;
  const step = Math.sign(to - from);
  for (let i = from + step; i !== to; i += step) {
    const when = 0.24 + 0.3 * ((i - from) / (to - from));
    tabs[i].querySelector("svg").animate(
      [
        { transform: "none", offset: Math.max(0, when - 0.16) },
        { transform: `scale(${MAGNIFY})`, offset: when },
        { transform: "none", offset: Math.min(1, when + 0.2) },
      ],
      { duration: SLIDE_MS },
    );
  }
}

// A finger along the tabs.
export function useTabLens(ref) {
  useEffect(() => {
    const nav = ref.current;
    const lens = nav.querySelector(".tab-lens");
    let slide = null;
    const letGo = () => {
      slide = null;
      delete nav.dataset.held;
      nav.querySelectorAll("[data-under]").forEach((tab) => tab.removeAttribute("data-under"));
    };
    const start = (e) => {
      // A second finger, or a slide whose end never came, lets go of the lens.
      letGo();
      if (e.touches.length !== 1 || reduced()) return;
      slide = { x: e.touches[0].clientX, y: e.touches[0].clientY, tabs: null };
    };
    const move = (e) => {
      if (!slide) return;
      if (e.touches.length !== 1) return letGo();
      const { clientX, clientY } = e.touches[0];
      if (!slide.tabs) {
        const dx = Math.abs(clientX - slide.x);
        if (dx < SLOP && Math.abs(clientY - slide.y) < SLOP) return;
        if (dx < Math.abs(clientY - slide.y) || !e.cancelable) {
          slide = null;
          return;
        }
        slide.tabs = tabsOf(nav);
        slide.over = slide.tabs.findIndex((tab) => tab.contains(e.target));
        lens.getAnimations().forEach((animation) => animation.cancel());
        nav.dataset.held = "";
      }
      e.preventDefault();
      const { tabs } = slide;
      const width = tabs[0].offsetWidth;
      const first = placeOf(tabs[0]);
      const last = placeOf(tabs.at(-1));
      const x = Math.max(
        first,
        Math.min(last, clientX - nav.getBoundingClientRect().left - width / 2),
      );
      lens.style.transform = pose(x);
      const over = Math.round((x - first) / width);
      if (over !== slide.over) tap("selection");
      slide.over = over;
      tabs.forEach((tab, i) => tab.toggleAttribute("data-under", i === over));
    };
    const end = (e) => {
      const was = slide;
      if (was?.tabs) {
        const tab = was.tabs[was.over];
        // The rest of the way on its own, then away (styles/layout.css).
        lens.style.transform = pose(placeOf(tab));
        if (e.type !== "touchcancel") tab.click();
      }
      letGo();
    };
    nav.addEventListener("touchstart", start, { passive: true });
    nav.addEventListener("touchmove", move, { passive: false });
    nav.addEventListener("touchend", end, { passive: true });
    nav.addEventListener("touchcancel", end, { passive: true });
    return () => {
      nav.removeEventListener("touchstart", start);
      nav.removeEventListener("touchmove", move);
      nav.removeEventListener("touchend", end);
      nav.removeEventListener("touchcancel", end);
    };
  }, [ref]);
}
