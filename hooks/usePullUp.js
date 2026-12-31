import { useCallback } from "react";
import { flushSync } from "react-dom";
import { createVelocityTracker, project } from "../motion.js";
import { tap } from "../haptics.js";
import { fullPlayer, holdFullPlayer, isMini } from "../player-sheets.js";
import { sheetControls } from "./useSheetDrag.js";

// The mini player pulled up becomes the full one, its top under the finger all
// the way; let go, it carries on at the finger's speed, up if it was thrown or
// is far enough, or back down into the mini player. (A tap on it opens it too,
// and the full one pulls down again: hooks/useSheetDrag.js.)

const SLOP = 6; // px before the first move counts
const LINE = 0.25; // of the way up: past it, a slow let-go opens
const DOWNWARD = 300; // px/s: moving down this fast at let-go never opens

// Whether letting go `up` px from where it began, of `way` px in all, moving at
// `velocity` px/s (down is positive), opens it. Pure, so it can be tested.
export function releaseOpens({ up, way, velocity }) {
  if (velocity > DOWNWARD) return false;
  return up - project(velocity) > way * 0.5 || up > way * LINE;
}

export function usePullUp() {
  return useCallback((bar) => {
    if (!bar) return;
    let pull = null;
    const tracker = createVelocityTracker();
    const start = (e) => {
      if (pull?.sheet) pull.sheet.leave(0);
      pull = null;
      if (e.touches.length !== 1 || !isMini() || fullPlayer.getSnapshot()) return;
      const { clientX: x, clientY: y } = e.touches[0];
      pull = { x, y, sheet: null };
    };
    const move = (e) => {
      if (!pull) return;
      const { clientX, clientY } = e.touches[0];
      const dy = clientY - pull.y;
      if (!pull.sheet) {
        const dx = Math.abs(clientX - pull.x);
        if (dx < SLOP && Math.abs(dy) < SLOP) return;
        if (dy >= 0 || dx > -dy || !e.cancelable) {
          pull = null;
          return;
        }
        // In place before this move is over, so it is under the finger from
        // the first.
        flushSync(() => fullPlayer.set("pull"));
        pull.sheet = sheetControls(document.querySelector(".full-player"));
        if (!pull.sheet) {
          pull = null;
          return;
        }
        tracker.reset();
      }
      e.preventDefault();
      const { away } = pull.sheet;
      const y = Math.max(0, Math.min(away(), away() + dy));
      tracker.add(e.timeStamp, y);
      pull.at = y;
      pull.sheet.place(y);
      const past = away() - y > away() * LINE;
      if (past !== Boolean(pull.past)) tap("selection");
      pull.past = past;
    };
    const end = (e) => {
      const was = pull;
      pull = null;
      if (!was?.sheet) return;
      const way = was.sheet.away();
      const velocity = e.type === "touchcancel" ? 0 : tracker.velocity(e.timeStamp);
      if (e.type !== "touchcancel" && releaseOpens({ up: way - was.at, way, velocity })) {
        was.sheet.settle(velocity);
        holdFullPlayer();
      } else was.sheet.leave(velocity);
    };
    bar.addEventListener("touchstart", start, { passive: true });
    bar.addEventListener("touchmove", move, { passive: false });
    bar.addEventListener("touchend", end, { passive: true });
    bar.addEventListener("touchcancel", end, { passive: true });
    return () => {
      bar.removeEventListener("touchstart", start);
      bar.removeEventListener("touchmove", move);
      bar.removeEventListener("touchend", end);
      bar.removeEventListener("touchcancel", end);
    };
  }, []);
}
