import { useEffect, useRef } from "react";

// Under the phone's status bar (the time, signal and battery), once the
// page scrolls: a soft band of the page's own color with the content blurred
// behind it, fading down into the page, so text scrolling up never sits
// half-covered under the clock (as in Spotify). Only where there is a
// status bar to clear (a safe area at the top); none in a browser.
export function StatusScrim() {
  const ref = useRef(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      if (ref.current) ref.current.dataset.on = window.scrollY > 4 ? "true" : "false";
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <div ref={ref} className="status-scrim" aria-hidden="true" />;
}

// At the foot of the screen the page goes out of focus, under the
// player and an upright phone's tabs (styles/layout.css), no farther up than
// there is more of it to come, so that its end is clear.
export function FootScrim() {
  const ref = useRef(null);
  useEffect(() => {
    const page = document.documentElement;
    const update = () => {
      const left = page.scrollHeight - window.scrollY - window.innerHeight;
      ref.current.style.setProperty("--left", `${Math.max(left, 0)}px`);
    };
    // Its end moves too, as a list grows or another screen opens.
    const size = new ResizeObserver(update);
    size.observe(document.body);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, []);
  return <FootBlur ref={ref} className="of-app" />;
}

// What blurs it: more toward the edge of the screen, in three steps. A story has
// its own, under its player.
export function FootBlur({ ref, className = "" }) {
  return (
    <div ref={ref} className={`foot-scrim ${className}`} aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}
