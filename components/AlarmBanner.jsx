import { useRef } from "react";
import { stageVars, useHeldTint } from "../art-tint.js";
import { clockParts } from "../clock-parts.js";
import { onAirAt } from "../catalog.js";
import { useNow } from "../hooks/useNow.js";
import { usePlayer } from "../hooks/usePlayer.js";
import { Icon, useModal } from "../ui.jsx";
import { AlarmShow } from "./AlarmShow.jsx";
import { Toast } from "./Toast.jsx";

const TODAY = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

// The radio alarm ringing: glass over the whole app, whatever is open in it, in
// the color of the show it wakes you to, until it is snoozed, stopped or let
// play on.
export function AlarmBanner({ alarm, ringTime, onSnooze, onDismiss, onKeep }) {
  const ref = useRef(null);
  const { station, streamId } = usePlayer();
  const now = new Date(useNow());
  const show = streamId === "xpn" ? onAirAt(now)?.show : null;
  const tint = useHeldTint(show?.img || null);
  const occurrence = new Date(ringTime ?? +now);
  const time = `${String(occurrence.getHours()).padStart(2, "0")}:${String(occurrence.getMinutes()).padStart(2, "0")}`;
  const [clock, period] = clockParts(time);
  useModal(ref, ".alarm-ring-time");
  return (
    <dialog
      ref={ref}
      className="alarm-ring"
      data-tinted={tint ? "" : undefined}
      style={tint ? stageVars(tint) : undefined}
      aria-label="Radio alarm"
      // Only its own keys end it: Escape, or Back, is too easy half asleep.
      onCancel={(e) => e.preventDefault()}
      // (A browser closes it all the same when asked twice.)
      onKeyDown={(e) => e.key === "Escape" && e.preventDefault()}
      onClose={(e) => e.currentTarget.isConnected && e.currentTarget.showModal()}
    >
      <span className="dust" aria-hidden="true" />
      <div className="alarm-ring-top" role="alert">
        <p>
          <span className="alarm-bell" aria-hidden="true">
            <Icon name="bell" size={22} />
          </span>
          Radio alarm<span className="sr-only">, {station.label}</span>
        </p>
        <h2 className="alarm-ring-time" tabIndex={-1}>
          {clock}
          {period && <small> {period}</small>}
        </h2>
        <p>{TODAY.format(occurrence)}</p>
      </div>
      <div className="alarm-ring-pane">
        <AlarmShow show={show} station={station} />
        <button className="alarm-snooze" onClick={onSnooze}>
          Snooze {alarm.snoozeMinutes} min
        </button>
        <div className="alarm-ring-keys">
          <button onClick={onDismiss}>Stop</button>
          <button onClick={onKeep}>Keep listening</button>
        </div>
      </div>
      <Toast inModal />
    </dialog>
  );
}
