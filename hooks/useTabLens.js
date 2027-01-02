import { useEffect } from "react";
import { reduced } from "../motion.js";
import { tap } from "../haptics.js";

// The glass lens rests behind the selected tab, following route changes via CSS.
// Sliding a finger temporarily moves it under the finger; release picks the
// tab, while cancellation restores the current route without navigating.
const SLOP = 10; // px along the tabs before a finger holds it
const tabsOf = (nav) => [...nav.querySelectorAll("button")];
const placeOf = (tab) => tab.offsetLeft;

// A finger along the tabs.
export function useTabLens(ref) {
  useEffect(() => {
    const nav = ref.current;
    const lens = nav.querySelector(".tab-lens");
    let slide = null;
    const letGo = () => {
      slide = null;
      delete nav.dataset.held;
      lens.style.removeProperty("transform");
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
      lens.style.transform = `translateX(${x}px)`;
      const over = Math.round((x - first) / width);
      if (over !== slide.over) tap("selection");
      slide.over = over;
      tabs.forEach((tab, i) => tab.toggleAttribute("data-under", i === over));
    };
    const end = (e) => {
      const was = slide;
      if (was?.tabs) {
        const tab = was.tabs[was.over];
        // The selected route now owns the lens position again.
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
