import { useEffect, useEffectEvent, useRef, useState } from "react";
import { alarmDue, alarmPlan, ringDay, useAlarmSettings } from "../alarm.js";
import {
  exactAlarmsAllowed,
  notificationsAreNative,
  openExactAlarmSetting,
} from "../notifications.js";
import { getAlarmKind, onAlarmAnswered, requestAlarm, syncAlarm } from "../phone-alarm.js";
import {
  getPlayerSnapshot,
  pauseStream,
  playStation,
  selectStream,
  setTemporaryVolume,
  stationIsOn,
  subscribePlayer,
} from "../player.js";
import { STREAMS } from "../streams.js";
import { showToast } from "../toast.js";
import { useEveryShow } from "./useEveryShow.js";
import { isOffline } from "./useOffline.js";
import { track } from "../analytics.js";

// How long the wake-up station has to start before WXPN plays instead.
const START_WITHIN_MS = 10000;

// Starts the wake-up station at the alarm volume. The station is selected
// first: switching while paused reports "paused", which would otherwise
// restore the everyday volume straight away.
function ring(settings) {
  selectStream(settings.streamId);
  setTemporaryVolume(settings.volume);
  playStation(settings.streamId);
}

// The radio alarm.
//   - In the iOS and Android apps it is set on the phone (phone-alarm.js), so
//     it rings with the app closed and the phone locked: as the iPhone's own
//     alarm, whose Listen starts the station, or as a notification. Tapping
//     that starts the station; with the app open, it plays straight away.
//   - In a browser it plays only while the page is open and the device awake.
export function useRadioAlarm() {
  const [alarm, updateAlarm] = useAlarmSettings();
  const [ringing, setRinging] = useState(false);
  const [ringTime, setRingTime] = useState(null);
  // A test from Settings is playing; the same key stops it.
  const [testing, setTesting] = useState(false);

  // Effect Events: the timers and listeners below always see the latest
  // settings, without being torn down each time lastTriggeredDate is written.
  const start = useEffectEvent((at) => {
    if (ringing || !alarm.enabled) return;
    const now = at || new Date();
    // Keep the occurrence that is ringing, even after clearing its snooze.
    const occurrence =
      alarm.snoozeUntil && alarm.snoozeUntil <= +now
        ? new Date(alarm.snoozeUntil)
        : new Date(`${ringDay(alarm, now)}T${alarm.time}:00`);
    setRingTime(Number.isFinite(+occurrence) ? +occurrence : +now);
    ring(alarm);
    setRinging(true);
    updateAlarm({ lastTriggeredDate: ringDay(alarm, now), snoozeUntil: 0 });
  });
  // Stopped some other way (the play button, the lock screen, headphones):
  // the alarm is over, so the banner goes and the next alarm can ring.
  // ring() reports its station switch before ringing is set, so this never
  // cancels an alarm as it starts.
  const onPlayerChange = useEffectEvent(() => {
    if (stationIsOn()) return;
    if (ringing) setRinging(false);
    if (testing) setTesting(false);
  });
  const checkDue = useEffectEvent(() => {
    const now = new Date();
    if (alarmDue(alarm, now)) start(now);
  });

  useEffect(() => subscribePlayer(() => onPlayerChange()), []);

  // A station that's off the air can't wake anyone, so WXPN takes over. (With
  // no connection at all, neither would play.)
  const waking = ringing || testing;
  useEffect(() => {
    if (!waking) return;
    const timer = setTimeout(() => {
      const { playing, streamId } = getPlayerSnapshot();
      if (playing || streamId === "xpn" || isOffline()) return;
      showToast(`${STREAMS[streamId].label} isn’t playing right now, so here’s WXPN.`);
      selectStream("xpn");
    }, START_WITHIN_MS);
    return () => clearTimeout(timer);
  }, [waking]);

  // Browser: check every 15 seconds while the alarm is on. No immediate
  // check: switching the alarm on should not ring it.
  useEffect(() => {
    if (notificationsAreNative() || !alarm.enabled) return;
    const timer = setInterval(() => checkDue(), 15000);
    return () => clearInterval(timer);
  }, [alarm.enabled]);

  // Native: the alarm's days on the phone, which repeats them each week by
  // itself (alarmPlan), checked again whenever the app comes back to the
  // foreground.
  const { enabled, time, streamId, snoozeUntil, lastTriggeredDate } = alarm;
  const days = alarm.repeatDays.join();
  const syncVersion = useRef(0);
  useEveryShow(() => {
    if (!notificationsAreNative()) return;
    const repeatDays = days ? days.split(",").map(Number) : [];
    const plan = alarmPlan({ enabled, time, snoozeUntil, lastTriggeredDate, repeatDays }).map(
      (a) => ({
        ...a,
        title: "Radio alarm",
        body: `${time < "12:00" ? "Good morning. " : ""}Tap to wake up to ${STREAMS[streamId].label}.`,
      }),
    );
    const version = ++syncVersion.current;
    syncAlarm(plan)
      .then((permission) => {
        if (version === syncVersion.current && enabled && permission === "denied") {
          updateAlarm({ enabled: false });
          showToast(
            getAlarmKind() === "notification"
              ? "Notifications are off for WXPN, so the alarm can’t ring. You can allow them in your phone’s Settings."
              : "This iPhone doesn’t let WXPN ring, so the alarm is off. Turn it on again to allow it.",
          );
        }
      })
      .catch(() => {});
  }, [enabled, time, streamId, days, snoozeUntil, lastTriggeredDate, updateAlarm]);

  // Native: the alarm answered.
  useEffect(() => onAlarmAnswered(() => start()), []);

  const stop = (snoozeMinutes) => {
    pauseStream();
    setRinging(false);
    updateAlarm({ snoozeUntil: snoozeMinutes ? Date.now() + snoozeMinutes * 60000 : 0 });
  };

  // Turning the alarm on in the phone apps asks to be allowed to ring.
  const setEnabled = async (on) => {
    if (on && !(await requestAlarm())) {
      const what = getAlarmKind() === "notification" ? "notifications" : "alarms";
      showToast(`Allow ${what} for WXPN in your phone’s Settings so the alarm can ring.`);
      return;
    }
    const saved = updateAlarm((current) => ({
      enabled: on,
      snoozeUntil: 0,
      ...(on && !current.repeatDays.length && { repeatDays: [1, 2, 3, 4, 5] }),
    }));
    if (saved === false)
      showToast(
        `This device is out of space, so the alarm is ${on ? "on" : "off"} only until WXPN closes.`,
      );
    if (on) track("turn_on", { feature: "alarm" });
    if (on && !(await exactAlarmsAllowed())) {
      showToast("To ring on time, WXPN needs Alarms & reminders turned on.", {
        label: "Turn on",
        onClick: openExactAlarmSetting,
      });
    }
  };

  return {
    alarm,
    updateAlarm,
    setEnabled,
    ringing,
    ringTime,
    snooze: () => stop(alarm.snoozeMinutes),
    dismiss: () => stop(0),
    // Awake, and listening on.
    keep: () => setRinging(false),
    testing,
    test: () => {
      if (testing && stationIsOn()) {
        pauseStream();
        return;
      }
      ring(alarm);
      setTesting(true);
    },
  };
}
