import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { SkeletonCard } from "./VideoCard.jsx";
import { Icon } from "../icons.jsx";
import { reduced } from "../motion.js";

// A row of cards that slides sideways off both edges of the screen, the next
// one in sight. `onEnd` runs as its end comes near, to bring more; `waiting`
// cards stand in for what is on its way, and `onRetry` is there when that
// failed. A mouse can't swipe, so it gets two arrows, unless every
// card is already in view. The keyboard can also operate those arrows.
export function Shelf({ ref, title, action, onEnd, onRetry, waiting = 0, children }) {
  const id = useId();
  const row = useRef(null);
  const [end, setEnd] = useState("start");
  const [fits, setFits] = useState(false);
  // As cards arrive (any render) and as the window changes size.
  useEffect(() => {
    const el = row.current;
    const measure = () => {
      const more = el.scrollWidth - el.clientWidth;
      setFits(more < 8);
      // Cards that arrive at the end make more to see, with no scroll to
      // say so: the next arrow opens again.
      if (more - el.scrollLeft >= 8) setEnd((was) => (was === "end" ? "" : was));
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    return () => sizes.disconnect();
  });
  const slide = (way) => {
    flushSync(() => setEnd("")); // Leaving the start, it settles on a card again.
    row.current.scrollBy({
      left: way * row.current.clientWidth * 0.8,
      behavior: reduced() ? "auto" : "smooth",
    });
  };
  const onScroll = ({ currentTarget: { scrollLeft, scrollWidth, clientWidth } }) => {
    const left = scrollWidth - clientWidth - scrollLeft;
    setEnd(scrollLeft < 8 ? "start" : left < 8 ? "end" : "");
    if (left < 2 * clientWidth) onEnd?.();
  };
  return (
    <section className="shelf" aria-labelledby={id} ref={ref}>
      <div className="section-heading">
        <h2 id={id}>{title}</h2>
        {action}
        <span className="shelf-arrows" hidden={fits}>
          <button
            className="icon-button"
            aria-label={`Previous in ${title}`}
            disabled={end === "start"}
            onClick={() => slide(-1)}
          >
            <Icon name="back" size={18} />
          </button>
          <button
            className="icon-button"
            aria-label={`Next in ${title}`}
            disabled={end === "end"}
            onClick={() => slide(1)}
          >
            <Icon name="chev" size={18} />
          </button>
        </span>
      </div>
      <div
        className="shelf-row"
        ref={row}
        data-end={end}
        onScroll={onScroll}
        onFocus={(e) => {
          const target = e.target;
          if (!target.matches(":focus-visible")) return;
          const card = target.closest(".video-card, .story-card") || target;
          const box = card.getBoundingClientRect(),
            viewport = e.currentTarget.getBoundingClientRect();
          if (box.left < viewport.left + 7 || box.right > viewport.right - 7) {
            card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
            const actual = card.getBoundingClientRect();
            const gap = 7;
            if (actual.right > viewport.right - gap)
              e.currentTarget.scrollLeft += actual.right - viewport.right + gap;
            else if (actual.left < viewport.left + gap)
              e.currentTarget.scrollLeft += actual.left - viewport.left - gap;
          }
        }}
      >
        {children}
        {onRetry ? (
          <p className="data-note" role="status">
            These couldn’t be loaded.{" "}
            <button className="text-button" onClick={onRetry}>
              Try again
            </button>
          </p>
        ) : (
          Array.from({ length: waiting }, (_, i) => <SkeletonCard key={i} />)
        )}
      </div>
    </section>
  );
}
