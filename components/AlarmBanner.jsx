import { createPortal } from "react-dom";
import { Icon, heightVar } from "../ui.jsx";
import { usePlayer } from "../hooks/usePlayer.js";
import { clockLabel } from "../time.js";
import { useFrontModal } from "./Toast.jsx";

const trackHeight = heightVar("--alarm-h");
// Over the sheet it is in, whatever that sheet's layout or scrolling.
const inFront = (el) => {
  const untrack = trackHeight(el);
  try {
    el?.showPopover();
  } catch {
    // no popovers in this web view: it is still at the top of the sheet
  }
  return untrack;
};

// The radio alarm ringing, across the top of every screen, and of any sheet or
// player open over it, until snoozed or dismissed.
export function AlarmBanner({ alarm, onSnooze, onDismiss }) {
  const { station } = usePlayer();
  const sheet = useFrontModal();
  const banner = (
    <div
      className="alarm-banner"
      role="alert"
      popover={sheet ? "manual" : undefined}
      ref={sheet ? inFront : trackHeight}
    >
      <span className="alarm-banner-title">
        <span className="alarm-bell" aria-hidden="true">
          <Icon name="bell" size={24} />
        </span>
        {/* What it is, small, then the time it went off, large. */}
        <span>
          <small>Radio alarm · {station.label}</small>
          <strong>{clockLabel(alarm.time)}</strong>
        </span>
      </span>
      <span className="alarm-banner-actions">
        <button className="alarm-snooze" onClick={onSnooze}>
          Snooze {alarm.snoozeMinutes} min
        </button>
        <button className="alarm-dismiss" onClick={onDismiss}>
          Dismiss
        </button>
      </span>
    </div>
  );
  return sheet ? createPortal(banner, sheet) : banner;
}
