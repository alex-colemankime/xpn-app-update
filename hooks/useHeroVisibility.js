import { useLayoutEffect } from "react";

// A button below the fold hasn't been passed. Only reveal the phone
// player when the bottom of Listen live crosses the top of the screen.
export function useHeroVisibility(ref) {
  useLayoutEffect(() => {
    const button = ref.current;
    const main = button?.closest(".main-shell");
    if (!main) return;
    const update = () => {
      main.toggleAttribute("data-past-play", button.getBoundingClientRect().bottom <= 0);
    };
    update();
    // Include the area below the viewport so a jump straight from the
    // playlist to the top of a short phone also crosses the threshold.
    const observer = new IntersectionObserver(update, {
      rootMargin: "0px 0px 100% 0px",
      threshold: [0, 0.01],
    });
    observer.observe(button);
    return () => {
      observer.disconnect();
      main.removeAttribute("data-past-play");
    };
  }, [ref]);
}
