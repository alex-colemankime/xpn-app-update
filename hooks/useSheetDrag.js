import { useCallback } from "react";
import { createVelocityTracker, project, rubberband, springTo } from "../motion.js";
import { tap } from "../haptics.js";

// A sheet that rises from the bottom of a phone (a show, a video, a song's
// menu) follows a finger pulled down from its top, one to one, and when let
// go it carries on at the finger's speed: thrown or pulled past halfway it
// leaves, otherwise it springs back. A moving sheet can be caught again
// mid-flight. Pulled up past its top it resists. Its backdrop lightens as
// it is pulled away, and a tick marks the point where letting go would
// close it. Its close button, a tap outside, Escape and Back all still
// close it.
//
// The drag starts only when the sheet is scrolled to its top and the
// finger's first move is down, so scrolling the sheet works as before. The
// listener that holds the page still while dragging is on the sheet alone,
// never on the page, so nothing else waits on it.

// Where a dialog is a sheet from the bottom, and where a menu is: there, and
// on a phone on its side (styles/menus.css).
const PHONE = "(max-width: 559px)";
const PHONE_MENU = `${PHONE}, (max-height: 500px)`;
const SLOP = 4; // px before the first move counts
const LINE = 0.28; // of the sheet's height: past it, a slow let-go closes
const LINE_MIN = 96; // px
const UPWARD = -300; // px/s: moving up this fast at let-go never closes
const DISMISS_WAIT_MS = 350; // how long a dismissed sheet has to close before it comes back

// Where a pull this far down must reach for a slow let-go to close it.
export const closeLine = (height) => Math.max(LINE_MIN, height * LINE);

// Whether letting go at `y` px down, moving at `velocity` px/s (down is
// positive), closes a sheet `height` px tall: if the throw would come to
// rest past halfway, or if it is already past the line and not moving back
// up. Pure, so it can be tested.
export function releaseCloses({ y, velocity, height }) {
  if (velocity < UPWARD) return false;
  if (y + project(velocity) > height * 0.5) return true;
  return y > closeLine(height) && velocity >= 0;
}

// Something between the touch and the sheet that is scrolled down, or a
// control the finger is using (a slider), keeps the touch for itself. The
// sheet's header (and its grabber above it) always pulls the sheet, however
// far down it is scrolled.
const HANDLE = ".dialog-header, .full-head, .watch-bar, .story-bar, .popover-menu-head";
const GRAB_PX = 28; // the top of the sheet, where the grabber sits
function startsDrag(target, sheet, y) {
  if (target.closest?.(HANDLE) || y - sheet.getBoundingClientRect().top < GRAB_PX) return true;
  for (let el = target; el && el !== sheet.parentElement; el = el.parentElement) {
    if (el.matches?.("input, textarea, select, iframe, [data-no-swipe]")) return false;
    if (el.scrollTop > 0) return false;
  }
  return true;
}

// Closes the sheet as its own Escape would: a dialog decides for itself (one
// that can't be dismissed stays), a popover simply hides.
function dismiss(sheet) {
  if (sheet.matches("[popover]")) {
    try {
      sheet.hidePopover();
    } catch {
      // already hidden
    }
  } else sheet.dispatchEvent(new Event("cancel", { cancelable: true }));
}

// The same moves for whoever else moves a sheet (the full player, which also
// rises from the mini player: hooks/usePullUp.js).
const moves = new WeakMap();
export const sheetControls = (sheet) => moves.get(sheet);

// A ref callback for the sheet: the dialog or menu itself, or the part of it
// that moves (a story's, over the player's bar, which stays). `data-anywhere`
// on it: a sheet on every screen it is on, not only a phone's.
export function useSheetDrag() {
  return useCallback((sheet) => {
    if (!sheet) return;
    const root = sheet.closest("dialog, [popover]");
    let drag = null;
    let offset = 0; // where the sheet is now, px below its resting place
    let stopSpring = () => {};
    const tracker = createVelocityTracker();
    // The sheet's height, measured as a pull begins and kept for its
    // frames and moves (reading layout on each would force it every frame).
    let tall = 0;
    const measure = () => (tall = sheet.getBoundingClientRect().height || 1);
    const height = () => tall || measure();
    // How far down it goes to leave: off the bottom, or for one that came out of
    // something, to that (--away, a share of its height).
    const away = () => height() * (parseFloat(sheet.style.getPropertyValue("--away")) || 1);
    const place = (y) => {
      offset = y;
      sheet.style.transition = "none";
      sheet.style.translate = `0 ${y}px`;
      sheet.style.setProperty("--sheet-pull", String(Math.max(0, Math.min(1, y / height()))));
    };
    const reset = () => {
      offset = 0;
      sheet.style.transition = "";
      sheet.style.translate = "";
      sheet.style.removeProperty("--sheet-pull");
    };
    const stillOpen = () =>
      sheet.isConnected && !root.dataset.closing && (root.open || root.matches?.(":popover-open"));
    // Back to rest, carrying the finger's speed; a little give only if it
    // was thrown.
    const settle = (velocity = 0) => {
      stopSpring = springTo({
        from: offset,
        to: 0,
        velocity,
        damping: Math.abs(velocity) > 500 ? 0.8 : 1,
        onFrame: place,
        onDone: reset,
      });
    };
    // Off at the finger's speed, then closed. A sheet that is
    // still open a moment later couldn't be dismissed, and comes back; one
    // that closed is put back in place, out of sight, for next time.
    const leave = (velocity = 0) => {
      stopSpring(); // it may still be on its way up
      measure(); // a phone may have been turned since
      stopSpring = springTo({
        from: offset,
        to: away(),
        velocity: Math.max(velocity, 0),
        response: 0.3,
        onFrame: place,
        onDone: () => {
          dismiss(root);
          // A sheet closed by the address (a show's, a host's) closes when
          // the history step lands, a moment after the cancel; looking
          // sooner would spring it back into view first. It waits out of
          // sight.
          setTimeout(() => (stillOpen() ? settle() : reset()), DISMISS_WAIT_MS);
        },
      });
    };
    const start = (e) => {
      cancel();
      if (e.touches.length !== 1) return;
      // On a wider screen a dialog is a panel, and a menu hangs from its
      // button; only a held row's menu, with nothing to hang from, is a
      // sheet there too.
      const menu = sheet.matches("[popover]");
      const phone = window.matchMedia?.(menu ? PHONE_MENU : PHONE).matches;
      const anywhere = sheet.hasAttribute("data-anywhere");
      if (!phone && !anywhere && (!menu || sheet.hasAttribute("data-hangs"))) return;
      // A sheet or menu open inside this one (a concert's calendar menu, a
      // hold menu over a show's sheet) is dragged on its own; this one
      // stays put.
      if (e.target.closest?.("dialog, [popover]") !== root) return;
      const t = e.touches[0];
      if (!startsDrag(e.target, sheet, t.clientY)) return;
      // Catch a moving sheet where it is, never where it was going.
      stopSpring();
      measure();
      drag = {
        x: t.clientX,
        y: t.clientY,
        from: offset,
        on: offset !== 0,
        // Caught past the line, it ticks only when it crosses back.
        past: offset > closeLine(height()),
      };
      tracker.reset();
      tracker.add(e.timeStamp, offset);
    };
    const move = (e) => {
      if (!drag) return;
      const t = e.touches[0];
      const dx = t.clientX - drag.x;
      const dy = t.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        // The first move decides: down and mostly down drags the sheet;
        // anything else is the sheet's own scrolling, left alone.
        if (dy <= 0 || Math.abs(dx) > dy || !e.cancelable) {
          cancel();
          return;
        }
        drag.on = true;
      }
      e.preventDefault();
      const raw = drag.from + dy;
      tracker.add(e.timeStamp, raw);
      // Above its resting place it resists, more the further it goes.
      place(raw >= 0 ? raw : rubberband(raw, height()));
      const past = raw > closeLine(height());
      if (past !== drag.past) {
        drag.past = past;
        tap("selection");
      }
    };
    // Interrupted (the system took the touch): back in place, never closed,
    // however far it had come.
    const cancel = () => {
      const was = drag;
      drag = null;
      if (was && (was.on || offset)) settle();
    };
    const end = (e) => {
      const was = drag;
      drag = null;
      if (!was?.on) {
        if (was && offset) settle();
        return;
      }
      // At the moment of letting go: a pull that stopped before the lift
      // isn't a throw.
      const velocity = tracker.velocity(e?.timeStamp);
      if (releaseCloses({ y: offset, velocity, height: height() })) leave(velocity);
      else settle(velocity);
    };
    moves.set(sheet, { away, place, settle, leave, gone: () => offset >= away() - 1 });
    sheet.addEventListener("touchstart", start, { passive: true });
    sheet.addEventListener("touchmove", move, { passive: false });
    sheet.addEventListener("touchend", end, { passive: true });
    sheet.addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      stopSpring();
      sheet.removeEventListener("touchstart", start);
      sheet.removeEventListener("touchmove", move);
      sheet.removeEventListener("touchend", end);
      sheet.removeEventListener("touchcancel", cancel);
    };
  }, []);
}
