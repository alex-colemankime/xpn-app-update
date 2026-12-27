import { Icon, heightVar } from "../ui.jsx";
import { usePlayer } from "../hooks/usePlayer.js";
import { clockLabel } from "../time.js";

const trackHeight = heightVar("--alarm-h");

// The radio alarm ringing, across the top of every screen until snoozed or
// dismissed.
export function AlarmBanner({ alarm, onSnooze, onDismiss }) {
  const { station } = usePlayer();
  return (
    <div className="alarm-banner" role="alert" ref={trackHeight}>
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
}
