import { useLayoutEffect, useRef } from "react";

// Move only an overflowing line, slowly enough to read it. Re-measure when
// the width, font or text changes; screen readers always receive one full line.
export function OverflowLine({ as: Tag = "span", className = "", children }) {
  const frame = useRef(null);
  const text = useRef(null);
  useLayoutEffect(() => {
    const box = frame.current;
    const line = text.current;
    const measure = () => {
      const distance = Math.max(0, Math.ceil(line.scrollWidth - box.clientWidth));
      box.toggleAttribute("data-overflow", distance > 1);
      box.style.setProperty("--line-distance", `-${distance}px`);
      box.style.setProperty("--line-duration", `${Math.max(5, distance / 22 + 3)}s`);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(box);
    resize.observe(line);
    measure();
    return () => resize.disconnect();
  }, []);
  return (
    <Tag className={`overflow-line ${className}`} ref={frame}>
      <span className="overflow-line-text" ref={text}>
        {children}
      </span>
    </Tag>
  );
}
