import { cancelSleepTimer, sleepUntil, startSleepTimer } from "../player.js";
import { onAirAt } from "../catalog.js";
import { stationClock } from "../time.js";
import { Icon, closeOnMenuBlur, focusFirstItem } from "../ui.jsx";
import { usePlayer, useSleepTimer } from "../hooks/usePlayer.js";
import { useNow } from "../hooks/useNow.js";
import { useSheetDrag } from "../hooks/useSheetDrag.js";

const SLEEP_CHOICES = [
  [15, "15 minutes"],
  [30, "30 minutes"],
  [45, "45 minutes"],
  [60, "1 hour"],
];

// Stop playback after a while, fading out; lives in a popover so it needs no
// screen of its own. Only offered while there is audio to stop.
export function SleepTimer({ onAirNow }) {
  const endsAt = useSleepTimer();
  const now = useNow();
  const { playing, connecting } = usePlayer();
  const drag = useSheetDrag();
  if (!endsAt && !playing && !connecting) return null;
  // The shared clock ticks every 15 seconds, so it can be that much behind;
  // allowed for, 15 minutes reads 15 the moment it's chosen, not 16.
  const left = endsAt ? Math.max(1, Math.ceil((endsAt - now - 15000) / 60000)) : 0;
  const close = () => document.getElementById("sleep-menu")?.hidePopover?.();
  const choose = (minutes) => {
    startSleepTimer(minutes);
    close();
  };
  // Worked out at the tap, from the clock and the show's real end time, so
  // a menu opened a moment ago can't stop a minute into the next show.
  const untilShowEnds = () => {
    const live = onAirAt();
    close();
    if (!live) return;
    sleepUntil(live.endsAt);
  };
  return (
    <>
      <button
        className={`text-button sleep-button ${endsAt ? "active" : ""}`}
        popoverTarget="sleep-menu"
      >
        <Icon name="moon" size={16} />
        {endsAt ? (
          <>
            Off in {left} min<span className="sr-only">, sleep timer. Change</span>
          </>
        ) : (
          "Sleep timer"
        )}
      </button>
      <div
        id="sleep-menu"
        ref={drag}
        onToggle={focusFirstItem}
        onBlur={closeOnMenuBlur}
        className="popover-menu sleep-menu"
        data-hangs="left"
        data-above
        popover="auto"
        role="dialog"
        aria-labelledby="sleep-title"
      >
        <div className="sleep-head">
          <p id="sleep-title" className="sleep-title">
            Sleep timer
          </p>
          <p className="sleep-sub">
            {endsAt
              ? `The radio turns off in ${left} min. Pick a new time, or cancel.`
              : "Turn the radio off after"}
          </p>
        </div>
        {SLEEP_CHOICES.map(([minutes, label]) => (
          <button key={minutes} onClick={() => choose(minutes)}>
            {label}
          </button>
        ))}
        {onAirNow && (
          <button onClick={untilShowEnds}>
            When {onAirNow.show.name} ends
            <small>{stationClock(onAirNow.endsAt)}</small>
          </button>
        )}
        {endsAt && (
          <button
            className="sleep-off"
            onClick={() => {
              cancelSleepTimer();
              close();
            }}
          >
            Cancel timer
          </button>
        )}
      </div>
    </>
  );
}
