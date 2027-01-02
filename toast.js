import { useSyncExternalStore } from "react";
import { createStore } from "./storage.js";

// One transient message at a time ("Copied to clipboard."), readable from
// anywhere without threading a callback through every screen. Every message
// clears itself. A short line ("Removed from Favorites", with Undo) is a
// small pill that goes quickly; a longer notice is a compact bar that stays
// a few seconds, a little longer with an action so there's time to use it.
// Never while keyboard focus is in it, so no one races the timer mid-action.
const EMPTY = { text: "", title: "", image: "", icon: "", action: null, brief: false };
const toastStore = createStore(EMPTY);
// Up to this many characters, a line without a title or picture is a pill.
const BRIEF_CHARS = 40;
const HIDE_AFTER_MS = { brief: 2000, briefAction: 3000, plain: 3000, action: 4500 };
let timer = null;
let held = false;
let pending = null;

const schedule = () => {
  clearTimeout(timer);
  const { text, title, action, brief } = toastStore.getSnapshot();
  if (!(text || title) || held) return;
  const wait = brief
    ? HIDE_AFTER_MS[action ? "briefAction" : "brief"]
    : HIDE_AFTER_MS[action ? "action" : "plain"];
  timer = setTimeout(() => showToast(""), wait);
};

// `message` is a line of text, or { title, text, image, icon } for a richer
// notice (a show reminder with the show's artwork, a saved concert).
export function showToast(message, action = null) {
  const m = typeof message === "string" ? { text: message } : message || {};
  if (!m.text && !m.title && pending) {
    const next = pending;
    pending = null;
    const notice = typeof next.message === "function" ? next.message() : next;
    if (notice) {
      showToast(notice.message, notice.action);
      return;
    }
  }
  // Any new message (or clearing) lets go of the hold: the button that had
  // the focus may be gone with no blur to say so.
  held = false;
  toastStore.set(
    m.text || m.title
      ? {
          text: m.text || "",
          title: m.title || "",
          image: m.image || "",
          icon: m.icon || "",
          action,
          brief: !m.title && !m.image && !m.icon && (m.text || "").length <= BRIEF_CHARS,
        }
      : EMPTY,
  );
  schedule();
}

// A background alert must not steal the action of a notice the listener
// is reading or about to tap. Keep the most recent pending announcement.
// A lazy announcement returns { message, action } or null at delivery, so
// data that can expire (like a concert match) is checked at the right time.
export function showToastWhenIdle(message, action = null) {
  const current = getToast();
  if (current.text || current.title) pending = { message, action };
  else if (typeof message === "function") {
    const notice = message();
    if (notice) showToast(notice.message, notice.action);
  } else showToast(message, action);
}

// Called while the listener's keyboard focus is on the toast.
export function holdToast(hold) {
  held = hold;
  schedule();
}

export const getToast = toastStore.getSnapshot;
export const useToast = () => useSyncExternalStore(toastStore.subscribe, getToast);
