import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alarmDue,
  alarmPlan,
  dueAlarmDate,
  ringDay,
  CATCHUP_MINUTES,
  rearmAlarm,
  normalizeAlarm,
} from "../alarm.js";

test("the alarm window catches a minute a throttled tab would skip", () => {
  const alarm = { enabled: true, time: "07:00", repeatDays: [2], lastTriggeredDate: "" };
  const at = (h, m, s = 0) => new Date(2026, 8, 8, h, m, s); // a Tuesday
  assert.equal(dueAlarmDate(alarm, at(6, 59, 59)), null);
  assert.equal(dueAlarmDate(alarm, at(7, 0, 30)), "2026-09-08");
  assert.equal(dueAlarmDate(alarm, at(7, 1, 5)), "2026-09-08");
  assert.equal(dueAlarmDate(alarm, at(7, 0 + CATCHUP_MINUTES, 0)), null);
  assert.equal(dueAlarmDate({ ...alarm, time: "bad" }, at(7, 0)), null);
});

test("an alarm just before midnight still rings when caught just after", () => {
  const alarm = { enabled: true, time: "23:59", repeatDays: [2], lastTriggeredDate: "" };
  const wednesday = new Date(2026, 8, 9, 0, 0, 30);
  assert.equal(dueAlarmDate(alarm, wednesday), "2026-09-08", "Tuesday's alarm");
  assert.equal(alarmDue(alarm, wednesday), "alarm");
  assert.equal(alarmDue({ ...alarm, lastTriggeredDate: "2026-09-08" }, wednesday), null);
});

test("alarmDue rings on repeat days inside the window, once per day", () => {
  const base = {
    enabled: true,
    time: "07:00",
    repeatDays: [1, 2, 3, 4, 5],
    lastTriggeredDate: "",
    snoozeUntil: 0,
  };
  const monday = (h, m) => new Date(2026, 8, 28, h, m); // Sept 28 2026 is a Monday
  assert.equal(alarmDue(base, monday(7, 0)), "alarm");
  assert.equal(alarmDue(base, monday(7, 1)), "alarm", "catches a skipped minute");
  assert.equal(alarmDue(base, monday(7, 2)), null);
  assert.equal(alarmDue(base, monday(6, 59)), null);
  assert.equal(alarmDue({ ...base, enabled: false }, monday(7, 0)), null);
  assert.equal(alarmDue({ ...base, lastTriggeredDate: "2026-09-28" }, monday(7, 0)), null);
  assert.equal(alarmDue({ ...base, repeatDays: [0, 6] }, monday(7, 0)), null);
});

test("a snooze rings when it ends, and a stale one never does", () => {
  const now = new Date(2026, 8, 28, 9, 30);
  const base = { enabled: true, time: "07:00", repeatDays: [1], lastTriggeredDate: "2026-09-28" };
  assert.equal(alarmDue({ ...base, snoozeUntil: now.getTime() + 60000 }, now), null);
  assert.equal(alarmDue({ ...base, snoozeUntil: now.getTime() - 30000 }, now), "snooze");
  // The device slept through the end of the snooze: late beats silent.
  assert.equal(alarmDue({ ...base, snoozeUntil: now.getTime() - 20 * 60000 }, now), "snooze");
  // Snoozed, switched off, re-enabled days later: must stay quiet.
  assert.equal(alarmDue({ ...base, snoozeUntil: now.getTime() - 3 * 86400000 }, now), null);
});

test("a ring is recorded on the day the alarm went off, not the day it ends", () => {
  // Every day at 11:55pm, snoozed 10 minutes: the snooze rings on Wednesday.
  const alarm = {
    enabled: true,
    time: "23:55",
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    lastTriggeredDate: "2026-09-08",
    snoozeUntil: 0,
  };
  const snoozeRings = new Date(2026, 8, 9, 0, 5); // Wednesday 12:05am
  const day = ringDay(alarm, snoozeRings);
  assert.equal(day, "2026-09-08", "Tuesday's alarm, snoozed past midnight");
  // So Wednesday's own alarm still rings, and is still planned.
  const after = { ...alarm, lastTriggeredDate: day };
  assert.equal(alarmDue(after, new Date(2026, 8, 9, 23, 55, 10)), "alarm");
  assert.ok(
    alarmPlan(after, snoozeRings).some((a) => a.at === new Date(2026, 8, 9, 23, 55).getTime()),
  );
});

test("an alarm tapped late counts for its own day; none chosen keeps what was recorded", () => {
  const alarm = { enabled: true, time: "07:00", repeatDays: [1], lastTriggeredDate: "" };
  // Monday's alarm, tapped on Tuesday afternoon.
  assert.equal(ringDay(alarm, new Date(2026, 8, 29, 15, 0)), "2026-09-28");
  assert.equal(ringDay(alarm, new Date(2026, 8, 28, 7, 0, 20)), "2026-09-28", "on time");
  assert.equal(ringDay({ ...alarm, repeatDays: [], lastTriggeredDate: "x" }, new Date()), "x");
});

test("the alarm's days read as part of a sentence", async () => {
  const { repeatPhrase } = await import("../alarm.js");
  assert.equal(repeatPhrase([1, 2, 3, 4, 5]), "on weekdays");
  assert.equal(repeatPhrase([0, 1, 2, 3, 4, 5, 6]), "every day");
  assert.equal(repeatPhrase([6, 0]), "on weekends");
  assert.equal(repeatPhrase([1, 3, 5]), "on Monday, Wednesday and Friday");
  assert.equal(repeatPhrase([2]), "on Tuesday");
  assert.equal(repeatPhrase([]), null);
});

test("invalid clock values do not roll over into another day", () => {
  assert.equal(normalizeAlarm({ time: "25:90" }).time, "07:00");
  assert.equal(normalizeAlarm({ time: "23:59" }).time, "23:59");
  assert.deepEqual(alarmPlan({ enabled: true, time: "24:00", repeatDays: [1] }), []);
  assert.equal(normalizeAlarm({ snoozeUntil: Infinity }).snoozeUntil, 0);
});

test("an old empty repeat schedule cannot remain armed", () => {
  const alarm = normalizeAlarm({ enabled: true, repeatDays: [] });
  assert.equal(alarm.enabled, false);
  assert.deepEqual(alarmPlan(alarm), []);
});

test("an alarm moved later on a day it already rang still rings", () => {
  const today = new Date(2026, 9, 7, 7, 0); // a Wednesday
  const rang = normalizeAlarm({
    enabled: true,
    time: "07:00",
    repeatDays: [3],
    lastTriggeredDate: "2026-10-07",
  });
  const moved = rearmAlarm(rang, { ...rang, time: "14:00" }, new Date(2026, 9, 7, 9, 0).getTime());
  assert.equal(alarmDue(moved, new Date(2026, 9, 7, 14, 0)), "alarm");
  assert.equal(
    alarmPlan(moved, new Date(2026, 9, 7, 9, 0))[0].at,
    new Date(2026, 9, 7, 14, 0).getTime(),
  );
  assert.equal(alarmDue(rang, today), null, "unmoved, it rings once a day");
});

test("switching the alarm on just after its time doesn't ring it", () => {
  const off = normalizeAlarm({ enabled: false, time: "07:00", repeatDays: [3] });
  const on = rearmAlarm(off, { ...off, enabled: true }, new Date(2026, 9, 7, 7, 1).getTime());
  assert.equal(alarmDue(on, new Date(2026, 9, 7, 7, 1, 15)), null);
  assert.equal(alarmDue(on, new Date(2026, 9, 14, 7, 0)), "alarm", "next week it rings");
});

test("editing a snoozed alarm replaces its old due time in both browser and native plans", () => {
  const at = (h, m) => new Date(2026, 9, 23, h, m);
  const original = normalizeAlarm({
    enabled: true,
    time: "07:00",
    repeatDays: [5],
    lastTriggeredDate: "2026-10-23",
    snoozeUntil: +at(7, 10),
  });
  const edited = rearmAlarm(original, { ...original, time: "07:05" }, +at(7, 2));
  assert.equal(edited.snoozeUntil, 0);
  assert.equal(alarmDue(edited, at(7, 5)), "alarm");
  assert.equal(alarmDue(edited, at(7, 10)), null);
  assert.deepEqual(
    alarmPlan(edited, at(7, 2)).map((p) => p.at),
    [+at(7, 5)],
  );
  const changedDays = rearmAlarm(original, { ...original, repeatDays: [6] }, +at(7, 2));
  assert.equal(changedDays.snoozeUntil, 0);
  assert.equal(alarmDue(changedDays, at(7, 10)), null);
  assert.equal(
    rearmAlarm(original, { ...original, volume: 35 }, +at(7, 2)).snoozeUntil,
    +at(7, 10),
  );
});
