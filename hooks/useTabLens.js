import { useEffect } from "react";
import { reduced } from "../motion.js";
import { tap } from "../haptics.js";

// The glass lens that goes from tab to tab, as on an iPhone's own tab bar: it
// moves directly to the chosen tab and fades. A finger that slides along
// the tabs holds it, and letting go picks the tab under it without a second
// animation. Only transforms and opacity move, so an older phone keeps up while
// the screen changes under it; reduced motion has none of it.
// (Apple's own bends the page behind it. No iPhone lets a web view do that:
// bugs.webkit.org, 245510.)

const SLIDE_MS = 220;
const SLOP = 10; // px along the tabs before a finger holds it

const tabsOf = (nav) => [...nav.querySelectorAll("button")];
const placeOf = (tab) => tab.offsetLeft;
const pose = (x, sx = 1, sy = 1) => `translateX(${x}px) scale(${sx}, ${sy})`;

// From tab `from` (-1: from none, it only blooms) to tab `to`.
export function slideLens(nav, from, to) {
  const lens = nav?.querySelector(".tab-lens");
  if (!lens?.animate || reduced() || from === to || nav.hasAttribute("data-held")) return;
  const tabs = tabsOf(nav);
  const b = placeOf(tabs[to]);
  const wasMoving = lens.getAnimations().length > 0;
  const previous = getComputedStyle(lens);
  const a =
    wasMoving && Number(previous.opacity) > 0.05
      ? previous.transform
      : pose(from < 0 ? b : placeOf(tabs[from]));
  lens.getAnimations().forEach((animation) => animation.cancel());
  lens.animate(
    [
      { transform: a, opacity: 0.8, easing: "ease-out" },
      { transform: pose(b), opacity: 1, offset: 0.65 },
      { transform: pose(b), opacity: 0 },
    ],
    { duration: SLIDE_MS },
  );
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
        // Keep data-held until the click has navigated. Releasing a drag
        // must not replay the animation from the tab we started on.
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
