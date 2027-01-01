import { useLayoutEffect } from "react";

// While the big controls are on screen, the player's bar, which would only
// repeat them, steps aside; it slides back once they scroll away
// (styles/player-bar.css). And while the stage reaches behind the tabs, or the
// phone's status bar, the page dissolves into its color there, not into its own
// (styles/layout.css, styles/responsive.css).
export function useHeroVisibility(ref) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    // As Listen opens, so the bar goes with the screen before it; where the
    // controls don't fit, the observer brings it back.
    root.dataset.heroVisible = "";
    root.dataset.colorBelow = "";
    let observers = [];
    const watch = (target, options, name, shown) => {
      const observer = new IntersectionObserver(
        (entries) => root.toggleAttribute(name, shown(entries.at(-1))),
        options,
      );
      observer.observe(target);
      observers.push(observer);
    };
    const stop = () => {
      observers.forEach((observer) => observer.disconnect());
      observers = [];
    };
    const nav = document.querySelector(".mobile-nav");
    const scrim = document.querySelector(".status-scrim");
    const observe = () => {
      stop();
      // A real phone's status bar and tabs cover parts of the window. A key
      // scrolling behind either one must give way to the mini player.
      const bottom = nav?.offsetHeight || 0;
      const top = Math.ceil((scrim?.offsetHeight || 0) / 1.45);
      // The primary transport is the handoff point. Clipping a secondary
      // action must not bring a second transport over the main button. An
      // explicit document root measures the embedded phone's own viewport.
      const primary = el.querySelector(".hero-play") || el;
      watch(
        primary,
        { root: document, rootMargin: `-${top}px 0px -${bottom}px 0px`, threshold: [0, 0.9, 1] },
        "data-hero-visible",
        (keys) => keys.isIntersecting && keys.intersectionRatio >= 0.9,
      );
      const stage = el.closest(".now-stage");
      const there = (color) => color.isIntersecting;
      const tabs = window.innerHeight - bottom;
      watch(stage, { root: document, rootMargin: `-${tabs}px 0px 0px` }, "data-color-below", there);
      // The line where the band under the clock starts to fade (.status-scrim).
      const clock = Math.round((scrim?.offsetHeight || 0) * 0.6);
      const under = window.innerHeight - clock - 1;
      watch(
        stage,
        { root: document, rootMargin: `-${clock}px 0px -${under}px` },
        "data-color-above",
        there,
      );
    };
    observe();
    // Enlarged type can put the song actions on a second row.
    const resize = new ResizeObserver(() => {
      root.style.setProperty("--listen-controls-h", el.offsetHeight + "px");
      observe();
    });
    resize.observe(el, { box: "border-box" });
    // Its padding too: iOS can give the page its insets after it has loaded.
    if (nav) resize.observe(nav, { box: "border-box" });
    if (scrim) resize.observe(scrim, { box: "border-box" });
    window.addEventListener("resize", observe);
    return () => {
      stop();
      resize.disconnect();
      root.style.removeProperty("--listen-controls-h");
      window.removeEventListener("resize", observe);
      delete root.dataset.heroVisible;
      delete root.dataset.colorBelow;
      delete root.dataset.colorAbove;
    };
  }, [ref]);
}
