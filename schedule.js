// What is on the air, worked out from the weekly schedule in shows.json.
// Everything here is pure: it takes the shows and an Eastern day/time (from
// time.js easternParts) so it can be tested with fixed moments.
//
// Schedule quirks this handles rather than papers over:
//   - A slot whose end is at or before its start runs past midnight
//     ("22:00"–"00:00" ends at midnight; "23:00"–"01:00" spills into the
//     next day's first hour).
//   - Gaps: some overnight hours have no show. Nothing is reported then;
//     the app never guesses a host.
//   - Overlaps: if two slots claim the same minute, the one that started
//     most recently wins.

import { DAYS, clockLabel, shiftDate } from "./time.js";

// "14:30" as minutes into the day (870), and back: minutes past midnight,
// or past the end of the day, wrap round ("25:00" reads "01:00").
const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
};
export const toHHMM = (minutes) => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

// A slot's span in minutes from the start of the day it is listed on.
const span = (slot) => {
  const start = toMinutes(slot.start);
  let end = toMinutes(slot.end);
  if (end <= start) end += 24 * 60;
  return { start, end };
};

// How long a slot ({ start, end }) runs, in minutes.
export const slotMinutes = (slot) => {
  const { start, end } = span(slot);
  return end - start;
};

// The Program Guide's groups for its archive: weekdays (5am–7pm),
// weeknights, weekends, and shows with no regular slot. A show goes by its
// main slot (the one on the most days); within a group, by when it first
// airs in the week, the small hours counted as the night before.
export const DAYPARTS = [
  ["weekdays", "Weekdays"],
  ["nights", "Weeknights"],
  ["weekends", "Weekends"],
  ["specials", "Specials and archives"],
];
export function daypart(show) {
  const schedule = show?.schedule || [];
  if (!schedule.length) return "specials";
  const main = schedule.reduce((a, b) => (b.days.length > a.days.length ? b : a));
  if (main.days.every((d) => d === "Saturday" || d === "Sunday")) return "weekends";
  const { start } = span(main);
  return start >= 300 && start < 1140 ? "weekdays" : "nights";
}
export function weekOrder(show) {
  const times = (show?.schedule || []).flatMap((slot) => {
    const { start } = span(slot);
    return slot.days.map((d) => DAYS.indexOf(d) * 1440 + (start < 300 ? start + 1440 : start));
  });
  return times.length ? Math.min(...times) : Infinity;
}

const dayIndex = (day) => DAYS.indexOf(day);
const dayAt = (index) => DAYS[(index + 7) % 7];

// Every slot, once for each day it airs, with its span in minutes.
function* slots(shows) {
  for (const show of Object.values(shows)) {
    for (const slot of show.schedule || []) {
      for (const day of slot.days) yield { show, slot, day, ...span(slot) };
    }
  }
}

// The show on the air at an Eastern { day, time }, or null.
export function onAir(shows, { day, time }) {
  const now = toMinutes(time);
  const today = dayIndex(day);
  let best = null;
  for (const s of slots(shows)) {
    const offset = s.day === day ? 0 : s.day === dayAt(today - 1) ? -24 * 60 : null;
    if (offset === null) continue;
    const start = s.start + offset;
    const end = s.end + offset;
    if (now >= start && now < end && (!best || start > best.start)) {
      best = { show: s.show, slot: s.slot, start, end, minutesLeft: end - now };
    }
  }
  return best;
}

const SHORT_DAYS = DAYS.map((d) => d.slice(0, 3));

// "Weekdays", "Weekends", "Daily", "Fridays", "Mon–Thu", "Wed & Thu".
function daysLabel(days) {
  const idx = days.map(dayIndex).sort((a, b) => a - b);
  const key = idx.join();
  if (key === "0,1,2,3,4,5,6") return "Daily";
  if (key === "0,1,2,3,4") return "Weekdays";
  if (key === "5,6") return "Weekends";
  if (idx.length === 1) return `${DAYS[idx[0]]}s`;
  const runs = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  if (runs && idx.length > 2) return `${SHORT_DAYS[idx[0]]}–${SHORT_DAYS[idx.at(-1)]}`;
  return idx.map((i) => SHORT_DAYS[i]).join(idx.length === 2 ? " & " : ", ");
}

// "2–4pm", "10am–2pm", "11pm–midnight", "noon–5pm".
function rangeLabel(start, end) {
  const a = clockLabel(start);
  const b = clockLabel(end);
  const half = (label) => label.match(/[ap]m$/)?.[0];
  return half(a) && half(a) === half(b) ? `${a.slice(0, -2)}–${b}` : `${a}–${b}`;
}

// When a show airs, in Eastern time, as lines such as "Weekdays, 2–4pm" or
// "Fridays, 10am–noon & 1–2pm". Days with the same hours share a line.
export function scheduleLines(show) {
  const byDay = new Map();
  for (const slot of show.schedule || []) {
    for (const day of slot.days) {
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(slot);
    }
  }
  const groups = new Map();
  for (const [day, daySlots] of byDay) {
    const ranges = daySlots
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((s) => rangeLabel(s.start, s.end))
      .join(" & ");
    if (!groups.has(ranges)) groups.set(ranges, []);
    groups.get(ranges).push(day);
  }
  return [...groups]
    .sort((a, b) => Math.min(...a[1].map(dayIndex)) - Math.min(...b[1].map(dayIndex)))
    .map(([ranges, days]) => `${daysLabel(days)}, ${ranges}`);
}

// When a show next starts after an Eastern { day, time }:
// { daysAhead, start, end, label } with a label such as "Today at 4pm" or
// "Friday at 10am".
// Null for shows with no schedule (they air on their own stream).
export function nextAiring(show, { day, time }) {
  const now = toMinutes(time);
  const today = dayIndex(day);
  let best = null;
  for (const slot of show.schedule || []) {
    const { start } = span(slot);
    for (const d of slot.days) {
      let ahead = (dayIndex(d) - today + 7) % 7;
      if (ahead === 0 && start <= now) ahead = 7; // today's slot already started
      const key = ahead * 1440 + start;
      if (!best || key < best.key) best = { key, daysAhead: ahead, slot, day: d };
    }
  }
  if (!best) return null;
  const when = best.daysAhead === 0 ? "Today" : best.daysAhead === 1 ? "Tomorrow" : best.day;
  return {
    daysAhead: best.daysAhead,
    start: best.slot.start,
    end: best.slot.end,
    label: `${when} at ${clockLabel(best.slot.start)}`,
  };
}

// Start times of the given shows over the next `days` days, soonest first,
// as Eastern { show, date, start }. Today's slots that have already begun
// are left out.
export function upcomingStarts(shows, showIds, { date, day, time }, days = 7) {
  const now = toMinutes(time);
  const today = dayIndex(day);
  const out = [];
  for (const id of showIds) {
    const show = shows[id];
    for (const slot of show?.schedule || []) {
      const start = toMinutes(slot.start);
      for (let k = 0; k <= days; k++) {
        if (!slot.days.includes(dayAt(today + k))) continue;
        if (k === 0 && start <= now) continue;
        out.push({ show, date: shiftDate(date, k), start: slot.start });
      }
    }
  }
  return out.sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}

// Whether a slot of today's is over at a time of day ("15:02"). One that ends
// at midnight or after it isn't, all day.
export const slotOver = (time) => (slot) => slot.end > slot.start && slot.end <= time;
