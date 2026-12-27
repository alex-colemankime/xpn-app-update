import { useLayoutEffect } from "react";

// While the big controls are on screen, the player's bar, which would only
// repeat them, steps aside; it slides back once they scroll away
// (styles/player-bar.css).
export function useHeroVisibility(ref) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    // Aside at once as Listen opens, not seen leaving; where the controls
    // don't fit, the observer brings it back.
    root.dataset.heroVisible = "";
    document
      .querySelector(".player-bar")
      ?.getAnimations()
      .forEach((move) => move.finish());
    let observer;
    const nav = document.querySelector(".mobile-nav");
    const observe = () => {
      observer?.disconnect();
      // The tab bar (phones) covers part of the window.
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
