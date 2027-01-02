import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { STATION_ART } from "./assets.js";
import { Icon } from "./icons.jsx";
import { Toast, modalClosed, modalOpened } from "./components/Toast.jsx";
import { useSheetDrag } from "./hooks/useSheetDrag.js";
import { useOffline } from "./hooks/useOffline.js";
import { manualShare, share } from "./share.js";

export { Icon, share };

// For a popover menu's onToggle: move focus to its first item when it opens,
// so keyboard and screen-reader users land inside it (the platform returns
// focus to the button when it closes).
export function focusFirstItem(e) {
  if (e.newState === "open") {
    e.currentTarget.querySelector("button, a")?.focus({ preventScroll: true });
  }
}

// A nonmodal menu must not leave a keyboard user on an obscured action.
export function closeOnMenuBlur(e) {
  const menu = e.currentTarget;
  if (e.relatedTarget && !menu.contains(e.relatedTarget)) {
    queueMicrotask(() => {
      if (menu.matches(":popover-open") && !menu.contains(document.activeElement))
        menu.hidePopover();
    });
  }
}

// Fit a browser calendar popover to the viewport. This uses ordinary anchor
// positioning (not position-try, which breaks open animations on iOS 26.0).
export function fitCalendarMenu(menu) {
  if (!menu.matches(":popover-open")) return;
  const opener = document.querySelector(`[popovertarget="${CSS.escape(menu.id)}"]`);
  if (
    !opener ||
    !CSS.supports("anchor-name: --a") ||
    !window.matchMedia("(min-width: 560px) and (min-height: 501px)").matches
  ) {
    menu.style.removeProperty("max-height");
    return;
  }
  const box = opener.getBoundingClientRect();
  const gap = 8;
  menu.style.removeProperty("max-height");
  const width = menu.offsetWidth;
  menu.dataset.hangs = box.right >= width + gap ? "right" : "left";
  const above = box.top - 2 * gap;
  const below = window.innerHeight - box.bottom - 2 * gap;
  const openAbove = menu.offsetHeight > below && above > below;
  menu.toggleAttribute("data-above", openAbove);
  menu.style.maxHeight = `${Math.max(0, openAbove ? above : below)}px`;
}

// A ref that keeps a CSS variable on the page set to the element's height
// while it is shown (a banner, the song's title), so a layout can make room
// for it.
export const heightVar = (name) => (el) => {
  if (!el) return;
  const root = document.documentElement;
  const set = () => root.style.setProperty(name, `${el.offsetHeight}px`);
  set();
  const observer = new ResizeObserver(set);
  observer.observe(el);
  return () => {
    observer.disconnect();
    root.style.removeProperty(name);
  };
};

// "World Cafe", "World Cafe and Funky Friday", "World Cafe, Funky Friday and 2 more".
export const nameList = (names) =>
  names.length <= 2
    ? names.join(" and ")
    : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;

// The station's lettering. As in WXPN's own logo, the "w" is set lighter so
// "xpn" carries the name. Other text is shown as is.
export function Wordmark({ text = "wxpn" }) {
  const split = /^w(?=xpn)/i.test(text);
  return (
    <span className="wordmark" aria-hidden="true">
      {split ? (
        <>
          <span className="wordmark-w">{text[0]}</span>
          {text.slice(1)}
        </>
      ) : (
        text
      )}
    </span>
  );
}

// Artwork that falls back to the station mark when a feed image is missing
// or fails to load, so a row never shows a broken-image icon.
export function Art({ src, alt = "", className = "", ...props }) {
  return (
    <img
      src={src || STATION_ART}
      alt={alt}
      className={className}
      decoding="async"
      onError={({ currentTarget: img }) => {
        // Not when it's the station mark itself that failed: it stays failed
        // rather than retrying forever.
        if (img.getAttribute("src") !== STATION_ART) img.src = STATION_ART;
      }}
      {...props}
    />
  );
}

// A text button that shows more of a list, with a chevron that turns up
// once it has (`expanded`).
export function MoreButton({ children, onClick, expanded, className = "" }) {
  return (
    <button
      className={`text-button ${className}`.trim()}
      aria-expanded={expanded}
      onClick={onClick}
    >
      {children}
      <Icon name="chevD" size={17} />
    </button>
  );
}

// Shows a <dialog> as a modal while it is on the page, which holds still
// behind it. Focus starts at its title (the selector given), so a screen
// reader reads it from the top and no button opens already outlined, and goes
// back where it was after. A browser without showModal (older than the app
// supports) gets it opened in place rather than the app failing.
// Several sheets may unmount in one navigation commit, in either order.
// Keep a single lock for the stack rather than restoring each sheet's old
// inline overflow (which may itself have been the lock).
const openSheets = new Set();
let previousOverflow = "";
function lockPage(el) {
  if (!openSheets.size) previousOverflow = document.body.style.overflow;
  openSheets.add(el);
  document.body.style.overflow = "hidden";
}
function unlockPage(el) {
  openSheets.delete(el);
  if (!openSheets.size) document.body.style.overflow = previousOverflow;
}

export function useModal(ref, title) {
  useEffect(() => {
    const el = ref.current;
    const previous = document.activeElement;
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
    modalOpened();
    el.querySelector(title)?.focus({ preventScroll: true });
    lockPage(el);
    return () => {
      modalClosed();
      if (typeof el.close === "function") el.close();
      else el.removeAttribute("open");
      unlockPage(el);
      // A focus target in a sheet that was removed alongside this one is gone.
      if (previous?.isConnected) previous.focus?.({ preventScroll: true });
      // Direct links have no originating row. Do not strand focus on the
      // body, nor steal it from another dialog that is opening.
      if (document.activeElement === document.body && !document.querySelector("dialog[open]")) {
        document.getElementById("main-content")?.focus({ preventScroll: true });
      }
    };
  }, [ref, title]);
}

// Native dialog provides focus containment, Escape dismissal, and a modal backdrop.
// Without `onClose` it can't be dismissed (no Close key, Escape or backdrop).
// `routed`: the address opened it (a show, a host), so Android's Back steps
// back through the address rather than closing every sheet at once.
export function Modal({
  title,
  children,
  onClose,
  className = "",
  style,
  routed = false,
  showDetail = false,
  restorePlace,
}) {
  const ref = useRef(null);
  const drag = useSheetDrag();
  const id = useId();
  useModal(ref, ".dialog-title");
  const top = restorePlace?.top;
  const focusIndex = restorePlace?.focus;
  useEffect(() => {
    if (top == null) return;
    const sheet = ref.current;
    const target = sheet.querySelectorAll("button, a[href], input")[focusIndex];
    target?.focus({ preventScroll: true });
    sheet.scrollTop = top;
  }, [top, focusIndex]);
  // Let a long title scroll away before it can cover the sheet's actions.
  useEffect(() => {
    const sheet = ref.current;
    const header = sheet.querySelector(".dialog-header");
    const resize = new ResizeObserver(() => {
      header.toggleAttribute("data-tall", header.offsetHeight > sheet.clientHeight * 0.4);
    });
    resize.observe(sheet);
    resize.observe(header);
    return () => resize.disconnect();
  }, []);
  return (
    <dialog
      ref={(el) => {
        ref.current = el;
        return drag(el);
      }}
      className={`detail-dialog ${className}`}
      style={style}
      data-routed={routed || undefined}
      data-show-detail={showDetail || undefined}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          onClose?.();
      }}
    >
      <div className="dialog-header">
        <h2 id={id} className="dialog-title" tabIndex={-1}>
          {title}
        </h2>
        {onClose && (
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        )}
        <Toast inModal inHeader />
      </div>
      {children}
    </dialog>
  );
}
// One choice among a few. "tabs" switches between views of a screen, or the
// station; "words" (a row of words, the chosen one underlined) picks a setting.
export function Segmented({ value, onChange, options, label, variant = "tabs" }) {
  return (
    <div className={variant === "words" ? "choices" : "segmented"} role="group" aria-label={label}>
      {options.map((option) => {
        const o = typeof option === "string" ? { value: option, label: option } : option;
        return (
          <button key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
// A station's own tile, where there's no artwork for it.
export const StationMark = ({ station: { shortMark } }) => (
  <span className="station-mark" style={{ "--letters": shortMark.length }} aria-hidden="true">
    {shortMark}
  </span>
);
// An empty list: what goes here and how. `link` makes the action a way to
// another screen ("Go to Videos ›") rather than a button that acts here.
export function Empty({ icon, title, children, action, onAction, link = false }) {
  return (
    <div className="empty-state">
      <Icon name={icon} size={32} />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action &&
        (link ? (
          <button className="text-button empty-link" onClick={onAction}>
            {action}
            <Icon name="chev" size={16} />
          </button>
        ) : (
          <button className="secondary-button" onClick={onAction}>
            {action}
          </button>
        ))}
    </div>
  );
}

// A search that found nothing: what wasn't found, a hint, and Clear search.
export const NoMatches = ({ title, onClear, children }) => (
  <Empty icon="search" title={title} action="Clear search" onAction={onClear}>
    {children}
  </Empty>
);
// Row-shaped placeholders while a list loads, so it appears in place rather
// than replacing a line of text. `rowClass` and `artClass` give the rows the
// shape of the list they stand in for.
export function SkeletonList({ label, count = 4, rowClass, artClass }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div className={`${rowClass} skeleton-row`} aria-hidden="true" key={i}>
          {artClass && <span className={`skeleton-block ${artClass}`} />}
          <span className="skeleton-lines">
            <span className="skeleton-block skeleton-line" />
            <span className="skeleton-block skeleton-line" />
          </span>
        </div>
      ))}
    </div>
  );
}

// `children`: what else belongs in the field, at its end (Concerts' Filters).
export function SearchField({ value, onChange, placeholder, children }) {
  const input = useRef(null);
  const id = useId();
  return (
    <div className="search-field">
      <label className="sr-only" htmlFor={id}>
        {placeholder}
      </label>
      <Icon name="search" size={18} />
      <input
        id={id}
        ref={input}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        enterKeyHint="search"
        // The list filters as they type, so the keyboard's Search key only
        // puts the keyboard away, to show what it found.
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      {value && (
        <button
          className="icon-button search-clear"
          aria-label="Clear the search"
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
        >
          <Icon name="close" size={16} />
        </button>
      )}
      {children}
    </div>
  );
}
// Under a list that didn't load: with no connection at all, waiting a few
// minutes won't help, so it says what will.
export function TryLater() {
  return useOffline()
    ? "You’re offline. This will load once you’re back online."
    : "Please try again in a few minutes.";
}

// A row that leads to a page on the web: an icon, a line and a note, and
// the arrow of a link that leaves the app (a chevron stays in it).
export function PromptLink({ href, title, note, onClick }) {
  return (
    <a
      className="prompt-row prompt-link"
      href={href}
      onClick={onClick}
      target="_blank"
      rel="noreferrer"
    >
      <span>
        <strong>{title}</strong>
        <small>{note}</small>
      </span>
      <Icon name="out" size={18} />
    </a>
  );
}

// Where nothing else can share (share.js): the words and link, selected, to
// copy by hand.
export function ManualShare() {
  const what = useSyncExternalStore(manualShare.subscribe, manualShare.getSnapshot);
  if (!what) return null;
  return (
    <Modal title={`Share ${what.title}`} onClose={() => manualShare.set(null)}>
      <div className="detail-body manual-share">
        <p className="data-note">
          This device can’t share or copy from here. Select the text and copy it.
        </p>
        <textarea
          readOnly
          aria-label="Text to share"
          rows={4}
          value={what.text}
          onFocus={(event) => event.target.select()}
        />
      </div>
    </Modal>
  );
}

// A volume setting: its name and level in words, then the slider.
export function VolumeSetting({ label, value, onChange }) {
  return (
    <label className="setting-row">
      <span>
        {label} <small className="setting-value">{value}%</small>
      </span>
      <input
        type="range"
        className="slim-range"
        min="0"
        max="100"
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        style={{ "--fill": `${value}%` }}
      />
    </label>
  );
}

// A setting with a few choices: its name, then the choices side by side, so
// every option is visible and one tap away (no dropdown to open).
export function ChoiceSetting({ label, value, onChange, options }) {
  return (
    <div className="setting-choice">
      <span className="setting-choice-label" aria-hidden="true">
        {label}
      </span>
      <Segmented
        label={label}
        variant="words"
        value={value}
        onChange={onChange}
        options={options}
      />
    </div>
  );
}

// An on/off switch. `label` names it, or `labelledBy` and `describedBy` point
// at the words beside it.
export function Switch({ on, onChange, label, labelledBy, describedBy }) {
  return (
    <button
      className={`switch ${on ? "checked" : ""}`}
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={() => onChange(!on)}
    >
      <span />
    </button>
  );
}
