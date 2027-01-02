import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Icon } from "../ui.jsx";
import { shiftDate } from "../time.js";
import { pickDay } from "../concerts.js";

// One month at a time, to pick days in (concerts.js, pickDay): a tap picks a
// day, a later one makes a range to it, and a picked day tapped again lets
// the dates go. `has` is the days with concerts, which have a dot. Only days from `min` to `max` can be picked. Dates are
// "YYYY-MM-DD", as the concert calendar has them.
const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_NAME = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const at = (iso) => new Date(`${iso}T12:00:00Z`);
const monthOf = (iso) => `${iso.slice(0, 7)}-01`;
const addMonths = (first, n) => {
  const d = at(first);
  d.setUTCMonth(d.getUTCMonth() + n, 1);
  return d.toISOString().slice(0, 10);
};
// A month's page starts with a Sunday, most often one of the month before.
const pageStart = (month) => shiftDate(month, -at(month).getUTCDay());

export function RangeCalendar({ from, to, min, max, has, onChange }) {
  // It opens at the last page with the chosen day, or today, on it: a month's
  // last days are on the next month's page too, and that has more to pick from.
  const [month, setMonth] = useState(() => {
    const day = from || min;
    const next = addMonths(monthOf(day), 1);
    return pageStart(next) <= day ? next : monthOf(day);
  });
  // Six whole weeks for every month, so the arrows never move.
  const first = pageStart(month);
  const days = Array.from({ length: 42 }, (_, i) => shiftDate(first, i));
  const atStart = month <= monthOf(min);
  const atEnd = Boolean(max) && month >= monthOf(max);
  const end = to || from;
  const grid = useRef(null);
  const [focused, setFocused] = useState(from || min);
  const allowed = (day) => day >= min && (!max || day <= max);
  const tabDay = days.includes(focused) && allowed(focused) ? focused : days.find(allowed);
  const move = (e, day) => {
    const shifts = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -at(day).getUTCDay(),
      End: 6 - at(day).getUTCDay(),
    };
    if (!(e.key in shifts)) return;
    e.preventDefault();
    const target = shiftDate(day, shifts[e.key]);
    const next = target < min ? min : max && target > max ? max : target;
    flushSync(() => {
      if (!days.includes(next)) setMonth(monthOf(next));
      setFocused(next);
    });
    grid.current?.querySelector(`[data-day="${next}"]`)?.focus();
  };
  return (
    <div className="range-calendar">
      <div className="range-month">
        <strong aria-live="polite">{MONTH.format(at(month))}</strong>
        <button
          className="icon-button"
          aria-label="Previous month"
          disabled={atStart}
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <Icon name="back" size={18} />
        </button>
        <button
          className="icon-button range-next"
          aria-label="Next month"
          disabled={atEnd}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <Icon name="back" size={18} />
        </button>
      </div>
      <div ref={grid} className="range-grid" role="group" aria-label="Days">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="range-weekday" aria-hidden="true">
            {w}
          </span>
        ))}
        {days.map((day) => {
          const inRange = from && day >= from && day <= end;
          const edge = day === from || day === end;
          return (
            <button
              key={day}
              className="range-day"
              disabled={day < min || Boolean(max && day > max)}
              data-outside={day.slice(0, 7) !== month.slice(0, 7) || undefined}
              aria-current={day === min ? "date" : undefined}
              data-has={has?.has(day) || undefined}
              data-in={inRange || undefined}
              data-edge={edge || undefined}
              data-start={(from && day === from && to && to !== from) || undefined}
              data-end={(to && day === to && to !== from) || undefined}
              aria-pressed={Boolean(inRange)}
              aria-label={DAY_NAME.format(at(day))}
              aria-description={has?.has(day) ? "Concerts listed" : undefined}
              data-day={day}
              tabIndex={day === tabDay ? 0 : -1}
              onFocus={() => setFocused(day)}
              onKeyDown={(e) => move(e, day)}
              onClick={() => onChange(pickDay({ from, to }, day))}
            >
              <span>{Number(day.slice(8))}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
