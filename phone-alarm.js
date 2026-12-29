// The radio alarm in the phone apps, as the best kind the phone allows:
//   - an iPhone's own alarm (iOS 26 and later, Apple's AlarmKit, through a
//     small plugin, "RadioAlarm": ios/App/App/RadioAlarmPlugin.swift), which
//     rings through silent mode and a Focus;
//   - otherwise a notification the phone keeps (notifications.js): Android,
//     older iPhones, and an iPhone whose listener said no to alarms.
// Only ever one of the two: whatever the phone has of the other kind is taken
// away before this kind is set, so no morning can ring twice.

import { useSyncExternalStore } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { createStore } from "./storage.js";
import { onNotification, requestNotifications, syncNotifications } from "./notifications.js";

const KIND = "radio-alarm";
const RadioAlarm = registerPlugin("RadioAlarm");

// The kind in use, for Settings to say: "alarm", the iPhone's own, or
// "notification". On an iPhone that could do better, a notification is
// "refused" when alarms are off for WXPN, and "ask" when the listener was
// never asked (the alarm was on before the phone or the app was updated).
const NOTIFICATION_KINDS = { denied: "refused", prompt: "ask" };
const kindStore = createStore("notification");
export const getAlarmKind = kindStore.getSnapshot;
export const useAlarmKind = () => useSyncExternalStore(kindStore.subscribe, getAlarmKind);

// The choice itself, with the phone passed in, so it can be tested. `kit` is
// the plugin: status() and request() answer { permission } ("granted",
// "denied", "prompt", or "none" where the phone has no such alarms), set()
// makes the phone's alarms match { alarms } and answers { set: [ids] }.
// `notify(plan)` does the same with notifications (syncNotifications), and
// `askToNotify()` asks for those.
export function createPhoneAlarm({ kit, notify, askToNotify, onKind = () => {} }) {
  const none = () => ({ permission: "none" });
  let latest = [];
  let queue = Promise.resolve();

  async function place(plan) {
    const { permission } = await kit.status().catch(none);
    if (permission === "granted") {
      await notify([]);
      // A snooze whose time passed since it was planned has rung.
      const alarms = plan
        .filter(({ at, on }) => on || at > Date.now())
        .map(({ id, at, on }) => ({ id, at, on }));
      const { set } = await kit.set({ alarms }).catch(() => ({ set: [] }));
      if (alarms.every(({ id }) => set.includes(id))) {
        onKind("alarm");
        return "granted";
      }
    }
    if (permission !== "none") await kit.set({ alarms: [] }).catch(() => {});
    onKind(NOTIFICATION_KINDS[permission] || "notification");
    const allowed = await notify(plan);
    // An iPhone that was only ever asked about alarms, now switched off: its
    // notifications can't ring either.
    return permission !== "none" && allowed === "prompt" ? "denied" : allowed;
  }

  // Make the phone ring for `plan` (alarm.js, alarmPlan, with the words of a
  // notification) and nothing else. One at a time, so quick changes can't
  // leave both kinds behind. Resolves to "denied" when nothing may ring.
  function sync(plan) {
    latest = plan;
    const result = queue.then(() => place(plan));
    queue = result.catch(() => {});
    return result;
  }

  // Ask, from a tap: for alarms, and if there are none to be had, for
  // notifications. An alarm that's already on moves over at once. True when
  // the alarm can ring.
  async function request() {
    const { permission } = await kit.request().catch(none);
    await sync(latest).catch(() => {});
    return permission === "granted" || askToNotify();
  }

  return { sync, request };
}

const phoneAlarm = createPhoneAlarm({
  kit: RadioAlarm,
  notify: (plan) => syncNotifications(KIND, plan),
  askToNotify: requestNotifications,
  onKind: kindStore.set,
});
export const syncAlarm = phoneAlarm.sync;
export const requestAlarm = phoneAlarm.request;

// Calls `handler()` when the alarm is answered: tapped, or going off while the
// app is open. The plugin holds that until something listens.
export function onAlarmAnswered(handler) {
  const off = onNotification(KIND, () => handler(), { whileOpen: true });
  if (Capacitor.getPlatform() !== "ios") return off;
  const listening = RadioAlarm.addListener("answered", () => handler());
  return () => {
    off();
    listening.then((listener) => listener.remove());
  };
}
