import { useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { ChoiceSetting, Icon, Switch, VolumeSetting } from "../ui.jsx";
import { DAY_LABELS, SNOOZE_OPTIONS, alarmPlan, repeatPhrase } from "../alarm.js";
import { stageVars, useHeldTint } from "../art-tint.js";
import { onAirAt } from "../catalog.js";
import { clockParts, hoursAndMinutes } from "../clock-parts.js";
import { useNow } from "../hooks/useNow.js";
import { notificationsAreNative } from "../notifications.js";
import { requestAlarm, useAlarmKind, useAlarmLingers } from "../phone-alarm.js";
import { VOLUME_SETTABLE } from "../player.js";
import { STATION_OPTIONS, STREAMS } from "../streams.js";
import { AlarmShow } from "./AlarmShow.jsx";
import { showToast } from "../toast.js";

const SNOOZE_CHOICES = SNOOZE_OPTIONS.map((n) => ({ value: n, label: `${n} min` }));

// A clock face whose hands show a "HH:MM" time.
function ClockFace({ time }) {
  const [h, m] = hoursAndMinutes(time);
  const minute = m * 6;
  const hour = (h % 12) * 30 + m / 2;
  return (
    <svg className="clock-face" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="17" />
      {[0, 90, 180, 270].map((a) => (
        <line
          key={a}
          className="clock-tick"
          x1="20"
          y1="5.5"
          x2="20"
          y2="8"
          transform={`rotate(${a} 20 20)`}
        />
      ))}
      <line
        className="clock-hour"
        x1="20"
        y1="20"
        x2="20"
        y2="11.5"
        style={{ rotate: `${hour}deg` }}
      />
      <line
        className="clock-minute"
        x1="20"
        y1="20"
        x2="20"
        y2="7.5"
        style={{ rotate: `${minute}deg` }}
      />
      <circle className="clock-pin" cx="20" cy="20" r="1.6" />
    </svg>
  );
}

// The alarm time, large, with a clock face set to it; tapping the face opens
// the system time picker. The time is shown as the clock writes it ("7:00",
// with a smaller "AM"); the native field takes over while it is being edited.
function AlarmTime({ time, onChange }) {
  const input = useRef(null);
  const [clock, period] = clockParts(time);
  const openPicker = () => {
    try {
      input.current.showPicker();
    } catch {
      input.current.focus();
    }
  };
  return (
    <div className="alarm-time">
      {/* The readback above already says the time; the field keeps its
          name for screen readers. */}
      <label className="sr-only" htmlFor="alarm-time">
        Alarm time, in your time zone
      </label>
      <div className="alarm-time-row">
        <span className="alarm-time-field">
          <input
            id="alarm-time"
            ref={input}
            type="time"
            value={time}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            required
          />
          <span className="alarm-time-display" aria-hidden="true">
            {clock}
            {period && <small>{period}</small>}
          </span>
        </span>
        <button
          type="button"
          className="clock-button"
          onClick={openPicker}
          tabIndex={-1}
          aria-hidden="true"
        >
          <ClockFace time={time} />
        </button>
      </div>
    </div>
  );
}

// The time and its days, in the color of the show they wake you to, which is
// under them on a pane of glass.
function AlarmPane({ alarm, children }) {
  const now = useNow();
  // The next of its days, not a pending snooze: the pane shows the alarm's
  // own time.
  const next = alarmPlan(alarm, new Date(now)).find((p) => p.on)?.at;
  const show = next && alarm.streamId === "xpn" ? onAirAt(new Date(next))?.show : null;
  const tint = useHeldTint(show?.img || null);
  return (
    <div
      className="alarm-pane"
      data-tinted={tint ? "" : undefined}
      style={tint ? stageVars(tint) : undefined}
    >
      <span className="dust" aria-hidden="true" />
      {children}
      <AlarmShow show={show} station={STREAMS[alarm.streamId]} />
    </div>
  );
}

// The radio alarm's settings: on or off, and while on, when, which days,
// which station, the snooze and the volume, and a test. Off, one line says
// what turning it on would do.
export function RadioAlarmPanel({ alarm, updateAlarm, onEnabled, onTest, testing }) {
  const now = useNow();
  const activeSnooze = alarm.snoozeUntil > now;
  const clockLabel = (at) =>
    new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(at));
  const changeSchedule = (patch) => {
    if (activeSnooze) {
      const next = alarmPlan(
        { ...alarm, ...patch, snoozeUntil: 0, lastTriggeredDate: "" },
        new Date(),
      ).find((p) => p.on);
      updateAlarm(patch);
      showToast(
        next
          ? `Snooze canceled. Next alarm ${new Intl.DateTimeFormat(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" }).format(new Date(next.at))}.`
          : "Snooze canceled.",
      );
    } else updateAlarm(patch);
  };
  const toggleDay = (id) => {
    if (alarm.repeatDays.length === 1 && alarm.repeatDays[0] === id) {
      showToast("Choose another day before removing this one.");
      return;
    }
    changeSchedule({
      repeatDays: alarm.repeatDays.includes(id)
        ? alarm.repeatDays.filter((x) => x !== id)
        : [...alarm.repeatDays, id].sort(),
    });
  };
  const kind = useAlarmKind();
  const lingers = useAlarmLingers();
  const [clock, period] = clockParts(alarm.time);
  // The alarm read back as what it does, its values in ink: "Wakes you at
  // 7:00 AM on weekdays to WXPN." The controls under it change each part.
  const days = repeatPhrase(alarm.repeatDays) || (!alarm.enabled ? "on weekdays" : null);
  const readback = (
    <>
      at <b>{`${clock} ${period}`.trim()}</b>
      {days && (
        <>
          {" "}
          <b>{days}</b>
        </>
      )}{" "}
      to <b>{STREAMS[alarm.streamId].label}</b>
    </>
  );
  return (
    <section className="settings-panel">
      <div className="section-heading">
        <h2 id="alarm-heading">Radio alarm</h2>
        <Switch
          on={alarm.enabled}
          onChange={onEnabled}
          labelledBy="alarm-heading"
          describedBy={alarm.enabled ? undefined : "alarm-summary"}
        />
      </div>
      {lingers && (
        <p className="data-note" role="status">
          This iPhone hasn’t confirmed your last alarm change. It may ring at the old time or miss
          the new one. WXPN tries again each time you open it.
        </p>
      )}
      {!alarm.enabled ? (
        <p className="data-note alarm-readback" id="alarm-summary">
          Turned on, it wakes you {readback}.
        </p>
      ) : (
        <>
          <p className="alarm-readback">
            Wakes you {readback}
            {/* A notification can be silenced; the iPhone's own alarm can't. */}
            {Capacitor.getPlatform() === "ios" &&
              kind !== "alarm" &&
              ", unless silent mode or a Focus such as Sleep mutes your iPhone"}
            .
          </p>
          {activeSnooze && (
            <div className="alarm-snooze-summary">
              <p role="status">Snoozed until {clockLabel(alarm.snoozeUntil)}.</p>
              <button className="text-button" onClick={() => updateAlarm({ snoozeUntil: 0 })}>
                Cancel snooze
              </button>
            </div>
          )}
          {kind === "ask" && (
            <button className="secondary-button" onClick={requestAlarm}>
              Let it ring in silent mode
            </button>
          )}
          {kind === "refused" && (
            <p className="data-note">
              Alarms are off for WXPN, so this one is a notification. Allow Alarms for WXPN in your
              iPhone’s Settings and it rings even then.
            </p>
          )}
          <AlarmPane alarm={alarm}>
            <AlarmTime
              time={alarm.time}
              onChange={(time) => {
                if (time !== alarm.time) changeSchedule({ time });
              }}
            />
            <div className="choices days" role="group" aria-label="Repeat alarm on">
              {DAY_LABELS.map((d) => (
                <button
                  key={d.id}
                  aria-label={d.label}
                  aria-pressed={alarm.repeatDays.includes(d.id)}
                  onClick={() => toggleDay(d.id)}
                >
                  {d.label.slice(0, 3)}
                </button>
              ))}
            </div>
          </AlarmPane>
          {!alarm.repeatDays.length && (
            <p className="data-note">Choose at least one day for the alarm to ring.</p>
          )}
          <ChoiceSetting
            label="Wake up to"
            value={alarm.streamId}
            onChange={(streamId) => updateAlarm({ streamId })}
            options={STATION_OPTIONS}
          />
          <ChoiceSetting
            label="Snooze for"
            value={alarm.snoozeMinutes}
            onChange={(snoozeMinutes) => updateAlarm({ snoozeMinutes })}
            options={SNOOZE_CHOICES}
          />
          {VOLUME_SETTABLE && (
            <VolumeSetting
              label="Alarm volume"
              value={alarm.volume}
              onChange={(volume) => updateAlarm({ volume })}
            />
          )}
          {/* A row like the others, with a small round key at its end. */}
          <button className="setting-row full-width alarm-test" onClick={onTest}>
            <span>
              {testing ? "Stop the test" : "Test the alarm"}
              <small>
                {STREAMS[alarm.streamId].label}
                {/* iPhone has no alarm volume of its own: its buttons set it. */}
                {VOLUME_SETTABLE && ", at the alarm volume"}
              </small>
            </span>
            <span className="round-key" data-on={testing || undefined} aria-hidden="true">
              <Icon name={testing ? "pause" : "play"} size={24} />
            </span>
          </button>
          <p className="data-note">
            {!notificationsAreNative()
              ? "In a browser, keep WXPN open and the screen on for the alarm to play."
              : kind === "alarm"
                ? "Rings as an alarm, even with the app closed. Tap Listen to start the station; you can snooze in the app."
                : "Rings as a notification, even with the app closed. Tap it to start the station."}
          </p>
        </>
      )}
    </section>
  );
}
