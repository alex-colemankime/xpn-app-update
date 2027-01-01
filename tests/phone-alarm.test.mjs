// Which kind of alarm the phone rings with (phone-alarm.js), and that it is
// only ever one: the iPhone's own alarm or a notification, never both.
import { test } from "node:test";
import assert from "node:assert/strict";
import { alarmPlan, normalizeAlarm } from "../alarm.js";
import { createScheduler } from "../notifications.js";
import { createPhoneAlarm } from "../phone-alarm.js";

// A stand-in phone: what it allows, the alarms and notifications it holds,
// and the kind Settings would name. Ringing twice for one time is an error
// the moment it could happen, not only at the end.
function phone({ alarms = "none", notifications = "granted" } = {}) {
  const it = { alarms, notifications, own: new Map(), notes: new Map(), kind: null, broken: false };
  const once = () => {
    const twice = [...it.own.keys()].filter((id) => it.notes.has(id));
    assert.deepEqual(twice, [], "set as an alarm and as a notification");
  };
  // Each call takes a turn, as calls to the phone do.
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  const scheduler = createScheduler({
    permission: async () => it.notifications,
    api: {
      getPending: async () => ({ notifications: [...it.notes.values()] }),
      cancel: async ({ notifications: gone }) => {
        await turn();
        gone.forEach((n) => it.notes.delete(n.id));
      },
      schedule: async ({ notifications: added }) => {
        await turn();
        added.forEach((n) => it.notes.set(n.id, n));
        once();
      },
    },
  });
  it.notify = (plan) => scheduler.sync("radio-alarm", plan);
  const answer = (now) => {
    if (it.alarms === "prompt") it.alarms = now;
    return { permission: it.alarms };
  };
  Object.assign(
    it,
    createPhoneAlarm({
      kit: {
        status: async () => ({ permission: it.alarms }),
        request: async () => answer(it.says || "granted"),
        set: async ({ alarms: wanted }) => {
          await turn();
          it.own.clear();
          for (const a of wanted) {
            if (it.broken && it.own.size) throw new Error("no more alarms");
            it.own.set(a.id, a);
          }
          once();
          return { set: [...it.own.keys()] };
        },
      },
      notify: it.notify,
      askToNotify: async () => {
        if (it.notifications === "prompt") it.notifications = it.saysToNotify || "granted";
        return it.notifications === "granted";
      },
      onKind: (kind) => (it.kind = kind),
    }),
  );
  return it;
}

const plan = (settings) =>
  alarmPlan(normalizeAlarm({ enabled: true, repeatDays: [1, 3, 5], ...settings })).map((a) => ({
    ...a,
    title: "Radio alarm",
    body: "Tap to wake up to WXPN.",
  }));
const ids = [1002, 1004, 1006];
const holds = (it) => ({ own: [...it.own.keys()].sort(), notes: [...it.notes.keys()].sort() });

test("an iPhone that allows alarms rings with its own, and no notification", async () => {
  const it = phone({ alarms: "granted", notifications: "prompt" });
  assert.equal(await it.sync(plan()), "granted");
  assert.deepEqual(holds(it), { own: ids, notes: [] });
  assert.equal(it.kind, "alarm");
  const { on } = it.own.get(1002);
  assert.deepEqual(on, { weekday: 2, hour: 7, minute: 0 }, "Monday's, every week");
});

test("Android and older iPhones keep the notification", async () => {
  const it = phone({ alarms: "none" });
  assert.equal(await it.sync(plan()), "granted");
  assert.deepEqual(holds(it), { own: [], notes: ids });
  assert.equal(it.kind, "notification");
  // Android has no such plugin at all: every call to it fails.
  const missing = async () => {
    throw new Error("not implemented on android");
  };
  const kinds = [];
  const android = createPhoneAlarm({
    kit: { status: missing, request: missing, set: missing },
    notify: it.notify,
    askToNotify: async () => true,
    onKind: (kind) => kinds.push(kind),
  });
  assert.equal(await android.request(), true);
  assert.equal(await android.sync(plan()), "granted");
  assert.deepEqual(holds(it), { own: [], notes: ids });
  assert.deepEqual([...new Set(kinds)], ["notification"]);
});

test("an alarm set as notifications before the update moves over once alarms are allowed", async () => {
  const it = phone({ alarms: "prompt" });
  await it.notify(plan()); // the app before the update
  await it.sync(plan());
  assert.deepEqual(
    holds(it),
    { own: [], notes: ids },
    "it still rings until the listener is asked",
  );
  assert.equal(it.kind, "ask");
  assert.equal(await it.request(), true);
  assert.deepEqual(holds(it), { own: ids, notes: [] });
  assert.equal(it.kind, "alarm");
});

test("alarms refused: it rings as a notification, and Settings can say why", async () => {
  const it = phone({ alarms: "prompt", notifications: "prompt" });
  it.says = "denied";
  assert.equal(await it.request(), true, "asked about notifications next");
  await it.sync(plan());
  assert.deepEqual(holds(it), { own: [], notes: ids });
  assert.equal(it.kind, "refused");

  // Neither allowed: it can't be turned on.
  const quiet = phone({ alarms: "denied", notifications: "denied" });
  assert.equal(await quiet.request(), false);
});

test("switched in the phone's Settings, either way, only one kind is left", async () => {
  const it = phone({ alarms: "denied" });
  await it.sync(plan());
  for (const [allowed, kind, left] of [
    ["granted", "alarm", { own: ids, notes: [] }],
    ["denied", "refused", { own: [], notes: ids }],
    ["granted", "alarm", { own: ids, notes: [] }],
  ]) {
    it.alarms = allowed;
    await it.sync(plan());
    assert.deepEqual(holds(it), left);
    assert.equal(it.kind, kind);
  }
});

test("turned off, nothing is left to ring", async () => {
  for (const alarms of ["none", "granted", "denied", "prompt"]) {
    const it = phone({ alarms });
    await it.sync(plan());
    await it.sync(plan({ enabled: false }));
    assert.deepEqual(holds(it), { own: [], notes: [] }, alarms);
  }
});

test("a phone that can't take every alarm rings with notifications instead", async () => {
  const it = phone({ alarms: "granted" });
  it.broken = true;
  assert.equal(await it.sync(plan()), "granted");
  assert.deepEqual(holds(it), { own: [], notes: ids });
  assert.equal(it.kind, "notification");
});

test("alarms switched off and notifications never asked about: nothing can ring", async () => {
  const it = phone({ alarms: "granted", notifications: "prompt" });
  await it.sync(plan());
  it.alarms = "denied";
  assert.equal(await it.sync(plan()), "denied", "so the app turns the alarm off and says so");
  assert.deepEqual(holds(it), { own: [], notes: [] });
});

test("a snooze that rang before alarms were allowed isn't set again", async () => {
  const it = phone({ alarms: "prompt" });
  await it.sync(plan({ snoozeUntil: Date.now() + 20 }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  await it.request();
  assert.deepEqual(holds(it).own, ids, "its days only");
});

test("quick changes while the permission changes end with one kind, the last plan's", async () => {
  const it = phone({ alarms: "prompt" });
  const snoozeUntil = Date.now() + 600000;
  await Promise.all([
    it.sync(plan()),
    it.request(),
    it.sync(plan({ repeatDays: [0] })),
    it.sync(plan({ repeatDays: [0, 6], snoozeUntil })),
  ]);
  assert.deepEqual(holds(it), { own: [1000, 1001, 1007], notes: [] });
  assert.equal(it.own.get(1000).at, snoozeUntil, "the snooze, once");
});

test("AlarmKit does not add a second alarm while the notification cancellation is unconfirmed", async () => {
  let placed = 0;
  let lingering = false;
  const phone = createPhoneAlarm({
    kit: {
      status: async () => ({ permission: "granted" }),
      set: async () => {
        placed++;
        return { set: [1] };
      },
    },
    notify: async () => "unconfirmed",
    askToNotify: async () => true,
    onLingering: (v) => {
      lingering = v;
    },
  });
  assert.equal(await phone.sync([{ id: 1, at: Date.now() + 60000 }]), "unconfirmed");
  assert.equal(placed, 0);
  assert.equal(lingering, true);
});

test("failed removal of a partial native alarm prevents a duplicate fallback", async () => {
  const plans = [];
  const phone = createPhoneAlarm({
    kit: {
      status: async () => ({ permission: "granted" }),
      set: async () => ({ set: [], left: [1] }),
    },
    notify: async (plan) => {
      plans.push(plan);
      return "granted";
    },
    askToNotify: async () => true,
  });
  assert.equal(await phone.sync([{ id: 1, at: Date.now() + 60000 }]), "unconfirmed");
  assert.deepEqual(plans, [[]]);
});
