// Station updates: messages the station publishes to the app without a new
// release, from one small JSON file it hosts (VITE_XPN_UPDATES_URL).
//
//   {
//     "updates": [
//       {
//         "id": "fall-drive-2026",          unique; dismissals remember it
//         "kind": "banner",                 a line across the top of every screen
//         "text": "The Fall Member Drive is on. Keep WXPN independent.",
//         "action": { "label": "Donate", "url": "https://xpn.org/donate/" },
//         "starts": "2026-10-05T06:00:00-04:00",
//         "ends": "2026-10-17T00:00:00-04:00",
//         "notify": [                       optional: member drive notifications,
//           {                               for listeners who turned them on
//             "at": "2026-10-16T08:00:00-04:00",
//             "title": "Last day of the Fall Member Drive",
//             "text": "There’s still time to give. Tap to donate."
//           }
//         ]
//       },
//       {
//         "id": "fan-2026-10-09",
//         "kind": "live",                   a video to watch, such as Free at Noon
//         "title": "Free at Noon: Wesley Stace",
//         "text": "Live from The Music Hall at World Stage",
//         "watch": "https://www.youtube.com/watch?v=…",
//         "image": "https://xpn.org/…/slide.jpg",   optional; or
//         "show": "freeatnoon",                     a show id, for its artwork
//         "starts": "2026-10-09T12:00:00-04:00",
//         "ends": "2026-10-09T13:00:00-04:00",
//         "notify": false                   optional: no "starting soon" notification
//       }
//     ]
//   }
//
// Times are ISO 8601 with an offset. Anything malformed is ignored rather
// than shown half-broken. Everything here is pure, so it can be tested.

import { oneLine, webUrl } from "./text.js";

export const LIVE_ANNOUNCE_MINUTES = 120; // a live video is announced this long before it starts
export const LIVE_ALERT_MINUTES = 10; // and notified this long before, to those who asked
const MAX_NOTICES = 6; // per banner

const text = (value, max = 280) => (typeof value === "string" ? oneLine(value, max) : "");

const time = (value) => {
  if (value == null || value === "") return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? undefined : t;
};

// One update in the app's shape, or null if it is unusable.
function normalizeUpdate(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = text(raw.id, 80);
  const kind = raw.kind === "live" ? "live" : raw.kind === "banner" ? "banner" : null;
  const starts = time(raw.starts);
  const ends = time(raw.ends);
  if (!id || !kind || starts === undefined || ends === undefined) return null;
  if (kind === "banner") {
    const message = text(raw.text);
    if (!message) return null;
    const label = text(raw.action?.label, 24);
    const url = webUrl(raw.action?.url);
    return {
      id,
      kind,
      text: message,
      action: label && url ? { label, url } : null,
      starts,
      ends,
      dismissible: raw.dismissible !== false,
      notify: (Array.isArray(raw.notify) ? raw.notify : [])
        .map((n) => ({ at: time(n?.at), title: text(n?.title, 80), text: text(n?.text, 160) }))
        .filter((n) => Number.isFinite(n.at) && n.title)
        .slice(0, MAX_NOTICES),
    };
  }
  const title = text(raw.title, 120);
  const watch = webUrl(raw.watch);
  if (!title || !watch || starts === null) return null; // a live video needs a start time
  return {
    id,
    kind,
    title,
    text: text(raw.text, 160),
    watch,
    image: webUrl(raw.image),
    show: text(raw.show, 40),
    starts,
    ends: ends ?? starts + 60 * 60000,
    dismissible: raw.dismissible !== false,
    notify: raw.notify !== false,
  };
}

// A successful HTTP response is not necessarily a station control document.
// An explicit empty list is valid, but a proxy error object is not.
const record = (value) => value != null && typeof value === "object" && !Array.isArray(value);

export function isUpdatesFile(json) {
  const config = json?.config;
  return (
    Array.isArray(json?.updates) &&
    // A list whose every entry is broken reads as some other document, unless
    // the file carries station settings: those (a stream address change, a
    // feature turned off) still apply past a mistyped banner.
    (json.updates.length === 0 ||
      normalizeUpdates(json).length > 0 ||
      (record(config) && Object.keys(config).length > 0)) &&
    (config == null ||
      (record(config) &&
        (config.streams == null || record(config.streams)) &&
        (config.off == null || Array.isArray(config.off)) &&
        (config.update == null || record(config.update))))
  );
}

export function normalizeUpdates(json) {
  const list = Array.isArray(json?.updates) ? json.updates : [];
  return list.map(normalizeUpdate).filter(Boolean);
}

// What to show at a moment: { banner, live } (either may be null).
//   - A banner runs between its start and end (either may be open).
//   - A live video is "soon" from LIVE_ANNOUNCE_MINUTES before it starts,
//     then "live" until it ends.
// The first matching entry in the file wins. Banners the listener has
// dismissed (`dismissed`, ids) are passed over, so another that is running
// can still show.
export function activeUpdates(updates, now = Date.now(), dismissed = []) {
  const banner =
    updates.find(
      (u) =>
        u.kind === "banner" &&
        !dismissed.includes(u.id) &&
        (u.starts == null || u.starts <= now) &&
        (u.ends == null || now < u.ends),
    ) || null;
  const video = updates.find(
    (u) => u.kind === "live" && u.starts - LIVE_ANNOUNCE_MINUTES * 60000 <= now && now < u.ends,
  );
  const live = video ? { ...video, state: now >= video.starts ? "live" : "soon" } : null;
  return { banner, live };
}

// Notifications from the station, for a listener who turned them on in
// Settings (`on`), planned from the updates file and scheduled on the phone,
// so they arrive with the app closed and need no push service:
//   - a live video, LIVE_ALERT_MINUTES before it starts, unless the file
//     says "notify": false or the show is one the listener already gets a
//     reminder for (`remindedShows`);
//   - a member drive banner, at each time in its "notify" list.
// Only what is still ahead and within `days`, soonest first. A phone learns
// of a new notice when the app next opens, so the station posts them ahead.
const MAX_ALERTS = 12;
export function alertPlan(
  updates,
  on = false,
  { now = Date.now(), days = 14, remindedShows = [] } = {},
) {
  const horizon = now + days * 86400000;
  const ahead = (at) => at > now && at <= horizon;
  if (!on) return [];
  const plan = [];
  for (const u of updates) {
    if (u.kind === "live" && u.notify && !remindedShows.includes(u.show)) {
      const at = u.starts - LIVE_ALERT_MINUTES * 60000;
      if (ahead(at))
        plan.push({
          key: `live:${u.id}`,
          at,
          title: u.title,
          body: `The live video starts in ${LIVE_ALERT_MINUTES} minutes. Tap to watch.`,
          extra: { action: "watch", live: u },
        });
    }
    if (u.kind === "banner") {
      for (const n of u.notify || []) {
        if (!ahead(n.at) || (u.ends != null && n.at >= u.ends)) continue;
        plan.push({
          key: `drive:${u.id}@${n.at}`,
          at: n.at,
          title: n.title,
          body: n.text || (u.action ? `Tap to ${u.action.label.toLowerCase()}.` : ""),
          extra: { action: "open", url: u.action?.url || "" },
        });
      }
    }
  }
  return plan.sort((a, b) => a.at - b.at).slice(0, MAX_ALERTS);
}

// Normalize YouTube's start-time forms before passing them to the player.
export function youTubeTime(parsed) {
  const fragment = new URLSearchParams(parsed.hash.slice(1));
  const raw =
    parsed.searchParams.get("start") ||
    parsed.searchParams.get("t") ||
    parsed.searchParams.get("time_continue") ||
    fragment.get("t") ||
    "";
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw);
  const time = /^\d+$/.test(raw)
    ? Number(raw)
    : m
      ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
      : 0;
  return Number.isSafeInteger(time) && time > 0 && time <= 86400 ? time : 0;
}

// Retain validated playlist context, not arbitrary embed parameters.
export function youTubeQueue(parsed) {
  const list = parsed.searchParams.get("list");
  const rawIndex = parsed.searchParams.get("index");
  if (!list || !/^[A-Za-z0-9_-]{10,128}$/.test(list)) return {};
  const index = /^\d{1,5}$/.test(rawIndex || "") ? Number(rawIndex) : 0;
  return { list, ...(index > 0 ? { index } : {}) };
}

// YouTube links play inside the app; other links open in the browser.
export function youTubeEmbed(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.replace(/^(www|m)\./, "");
  let id = null;
  if (host === "youtu.be") id = parsed.pathname.slice(1);
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parsed.pathname === "/watch") id = parsed.searchParams.get("v");
    else if (/^\/(live|embed|shorts)\//.test(parsed.pathname)) id = parsed.pathname.split("/")[2];
    if (
      parsed.pathname === "/embed/live_stream" &&
      /^UC[\w-]{22}$/.test(parsed.searchParams.get("channel") || "")
    ) {
      const channel = encodeURIComponent(parsed.searchParams.get("channel"));
      return `https://www.youtube-nocookie.com/embed/live_stream?channel=${channel}&autoplay=1&playsinline=1`;
    }
  }
  if (!id || !/^[\w-]{11}$/.test(id) || ["live_stream", "videoseries"].includes(id)) return null;
  const start = youTubeTime(parsed);
  const { list, index } = youTubeQueue(parsed);
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0${start ? `&start=${start}` : ""}${list ? `&list=${list}` : ""}${index ? `&index=${index}` : ""}`;
}
