// Build-time switches (see README). What is set up here can still be turned
// off and on by the station while the app runs (features.js).

// Placeholder content (sample station updates, and music services shown before
// they are configured) exists for design review only. It appears in `npm run
// dev` and in builds made with VITE_SHOW_SAMPLES=true, such as the GitHub
// Pages preview, and never in a production build of the app. vite.config.js
// defines __SHOW_SAMPLES__ as a literal, so production builds drop the samples
// entirely; outside Vite (unit tests) it is off.
export const SHOW_SAMPLES = typeof __SHOW_SAMPLES__ === "boolean" && __SHOW_SAMPLES__;

// The concert calendar: The Events Calendar's REST API on xpn.org, the same
// source as the calendar page on the website. VITE_XPN_CONCERTS_ENDPOINT
// points elsewhere, or "off" removes the Concerts tab (Settings then links
// to the calendar on xpn.org).
const concertsSetting = import.meta.env?.VITE_XPN_CONCERTS_ENDPOINT;
export const CONCERTS_ENDPOINT =
  concertsSetting === "off"
    ? ""
    : concertsSetting || "https://xpn.org/wp-json/tribe/events/v1/events";
export const CONCERTS_ENABLED = Boolean(CONCERTS_ENDPOINT);

// Station updates (a member-drive banner, a live video to watch) and the app
// switches (remote-config.js): a small JSON file the station edits; see
// updates.js and README. Production builds read control/updates.json as
// published with this repository's GitHub Pages site; VITE_XPN_UPDATES_URL
// points elsewhere (an Advanced Ads group, a file on xpn.org), or "off".
// Development and the design preview show sample updates instead.
export const UPDATES_DEFAULT = "https://alex-colemankime.github.io/xpn-app-update/updates.json";
export function updatesUrl(setting, production) {
  if (setting === "off") return "";
  return setting || (production ? UPDATES_DEFAULT : "");
}
export const UPDATES_URL = updatesUrl(
  import.meta.env?.VITE_XPN_UPDATES_URL,
  Boolean(import.meta.env?.PROD) && !SHOW_SAMPLES,
);

// The station's picture at a public address, for a TV playing the station
// (player.js), which can't read the files inside the app. From the same Pages
// site; VITE_STATION_ART_URL points elsewhere.
export const PUBLIC_STATION_ART =
  import.meta.env?.VITE_STATION_ART_URL ||
  "https://alex-colemankime.github.io/xpn-app-update/icons/station-art.jpg";

// Push notifications (push.js): where the app registers a phone's push token,
// and whether the listener wants the station's notices, for the station's
// sender. Unset: those notifications are planned on the phone instead.
export const PUSH_REGISTER_URL = import.meta.env?.VITE_PUSH_REGISTER_URL || "";

// Usage and crash reporting (analytics.js): WXPN's "WXPN App" GA4 property
// (account 552242, property 558304207, stream "WXPN app"). Production
// builds report there; VITE_GA4_ID names another property, or "off" (the
// design preview and the end-to-end tests). Development and tests never
// report.
export const GA4_DEFAULT = "G-JDR8LLHT18";
export function ga4Id(setting, production) {
  if (setting === "off" || !production) return "";
  return /^G-[A-Z0-9]+$/.test(setting || "") ? setting : GA4_DEFAULT;
}
export const GA4_ID = ga4Id(import.meta.env?.VITE_GA4_ID, Boolean(import.meta.env?.PROD));

// The livestream page on xpn.org, read during Free at Noon so the week's
// video appears without a station update (see updates.js). "off" disables.
const livestreamSetting = import.meta.env?.VITE_XPN_LIVESTREAM_PAGE;
export const LIVESTREAM_PAGE_URL =
  livestreamSetting === "off"
    ? ""
    : livestreamSetting ||
      "https://xpn.org/wp-json/wp/v2/pages?slug=livestream&_fields=title,content,modified_gmt";

// Playlist sync for saved songs (see music-services.js). Each service appears
// only when configured:
//   VITE_SPOTIFY_CLIENT_ID             a Spotify app's client ID (no secret)
//   VITE_APPLE_MUSIC_TOKEN_URL         an endpoint that returns { token }, a
//                                      MusicKit developer token, or
//   VITE_APPLE_MUSIC_DEVELOPER_TOKEN   such a token itself (expires; prefer
//                                      the URL)
export const SPOTIFY_CLIENT_ID = import.meta.env?.VITE_SPOTIFY_CLIENT_ID || "";
export const APPLE_MUSIC_TOKEN_URL = import.meta.env?.VITE_APPLE_MUSIC_TOKEN_URL || "";
export const APPLE_MUSIC_DEVELOPER_TOKEN = import.meta.env?.VITE_APPLE_MUSIC_DEVELOPER_TOKEN || "";

// The audio archive (archive.js): where listeners' on-demand episodes come
// from, as "show=URL" pairs separated by commas, where show is a show id from
// shows.json and the URL is the show's page on xpn.org (its archive list) or
// a podcast feed. Default: every show xpn.org archives. "off" removes the
// Archive tab.
const DEFAULT_ARCHIVE_FEEDS = [
  "sleepyhollow=https://xpn.org/program/sleepy-hollow/",
  "funky=https://xpn.org/program/funky-friday/",
  "landlost=https://xpn.org/program/land-of-the-lost/",
  "worldcafe=https://xpn.org/program/world-cafe/",
].join(",");
export function parseArchiveFeeds(setting) {
  if (setting === "off") return [];
  return String(setting || DEFAULT_ARCHIVE_FEEDS)
    .split(",")
    .map((pair) => pair.trim().split(/=(.+)/))
    .filter(([show, url]) => /^[a-z0-9-]+$/.test(show || "") && /^https:\/\//.test(url || ""))
    .map(([show, url]) => ({ show, url: url.trim() }));
}
export const ARCHIVE_FEEDS = parseArchiveFeeds(import.meta.env?.VITE_XPN_ARCHIVE_FEEDS);
export const ARCHIVE_ENABLED = ARCHIVE_FEEDS.length > 0;

// Videos (videos.js): Brightcove playlists, each a section of the Videos tab,
// read with Brightcove's Playback API and played in a Brightcove Player.
//   VITE_BRIGHTCOVE_ACCOUNT  the account the playlists live in. Default: the
//                            NPR Music Video Network, whose World Cafe and
//                            WXPN collections are livesessions.npr.org's.
//   VITE_BRIGHTCOVE_PLAYER   the account's player (its id; default "default").
//                            The app reads the player's public policy key
//                            from its config, so nothing secret is built in.
//   VITE_BRIGHTCOVE_VIDEOS   "Section name=playlist id" pairs, comma
//                            separated, in order; "off" removes the tab.
const DEFAULT_VIDEO_SECTIONS = "World Cafe=1876180529963365406,WXPN=1874727417810648125";
export function parseVideoSections(setting) {
  if (setting === "off") return [];
  return String(setting || DEFAULT_VIDEO_SECTIONS)
    .split(",")
    .map((pair) => pair.trim().split(/=(?=\d+$)/))
    .filter(([label, id]) => label?.trim() && /^\d+$/.test(id || ""))
    .map(([label, id]) => ({ label: label.trim(), playlist: id }));
}
export const VIDEO_ACCOUNT = /^\d+$/.test(import.meta.env?.VITE_BRIGHTCOVE_ACCOUNT || "")
  ? import.meta.env.VITE_BRIGHTCOVE_ACCOUNT
  : "6416366397001";
export const VIDEO_PLAYER = /^[\w-]+$/.test(import.meta.env?.VITE_BRIGHTCOVE_PLAYER || "")
  ? import.meta.env.VITE_BRIGHTCOVE_PLAYER
  : "default";
export const VIDEO_SECTIONS = parseVideoSections(import.meta.env?.VITE_BRIGHTCOVE_VIDEOS);
export const VIDEOS_ENABLED = VIDEO_SECTIONS.length > 0;
