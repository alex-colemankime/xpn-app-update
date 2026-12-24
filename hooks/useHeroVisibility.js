import { useLayoutEffect } from "react";

// While the big controls are on screen, the phone layout hides the mini
// player, which would only repeat them; it slides back once they scroll away.
// Measured before the page is first drawn: the observer answers a moment
// later, and until then the mini player would show over the controls.
export function useHeroVisibility(ref) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    let observer;
    const nav = document.querySelector(".mobile-nav");
    const observe = () => {
      observer?.disconnect();
      // The tab bar covers part of the viewport. The mini player steps aside
      // as soon as the full main transport fits above the navigation.
      const bottom = nav?.offsetHeight || 0;
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.99)
            root.dataset.heroVisible = "";
          else delete root.dataset.heroVisible;
        },
        { rootMargin: `0px 0px -${bottom}px 0px`, threshold: [0, 0.99, 1] },
      );
      observer.observe(el);
    };
    const { top, bottom } = el.getBoundingClientRect();
    if (top >= 0 && bottom <= window.innerHeight - (nav?.offsetHeight || 0))
      root.dataset.heroVisible = "";
    observe();
    const resize = new ResizeObserver(observe);
    // Its padding too: iOS can give the page its insets after it has loaded.
    if (nav) resize.observe(nav, { box: "border-box" });
    window.addEventListener("resize", observe);
    return () => {
      observer?.disconnect();
      resize.disconnect();
      window.removeEventListener("resize", observe);
      delete root.dataset.heroVisible;
    };
  }, [ref]);
}
