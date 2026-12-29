import { useEffect, useState } from "react";
import { reduced } from "../motion.js";

// `value` while there is one, and the last one for `ms` more, so what it shows
// can leave the way it came.
export function useLinger(value, ms) {
  const [shown, setShown] = useState(value);
  if (value && value !== shown) setShown(value);
  useEffect(() => {
    if (value || !shown) return;
    const timer = setTimeout(() => setShown(null), reduced() ? 0 : ms);
    return () => clearTimeout(timer);
  }, [value, shown, ms]);
  return shown;
}
