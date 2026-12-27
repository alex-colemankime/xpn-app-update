import suppliedHosts from "./hosts.json" with { type: "json" };
import suppliedShows from "./shows.json" with { type: "json" };
import { publicAsset } from "./assets.js";
import { slotMinutes } from "./schedule.js";

// WXPN's hosts, from xpn.org's own host pages (tools/fetch-hosts.mjs): who
// they are, the line under their name there ("Sleepy Hollow"), their bio, a
// square portrait and the shows (shows.json ids) they host. By name.
// A host with no page of their own there (a syndicated show's, or one not on
// staff) is still listed, from the show they host.
const WITHOUT_PAGES = [
  ["ben-vaughn", "Ben Vaughn", "benvaughn"],
  ["nick-spitzer", "Nick Spitzer", "americanroutes"],
];
// A show's time on the air in a week, so a host's main show leads their list.
const weeklyMinutes = (id) =>
  (suppliedShows[id]?.schedule || []).reduce(
    (sum, slot) => sum + slotMinutes(slot) * slot.days.length,
    0,
  );
export const HOSTS = [
  ...Object.values(suppliedHosts),
  ...WITHOUT_PAGES.filter(([slug]) => !suppliedHosts[slug]).map(([slug, name, show]) => ({
    slug,
    name,
    when: suppliedShows[show].name,
    bio: [],
    img: null,
    page: suppliedShows[show].page,
    shows: [show],
  })),
]
  .map((host) => ({
    ...host,
    img: host.img ? publicAsset(host.img) : null,
    shows: [...host.shows].sort((a, b) => weeklyMinutes(b) - weeklyMinutes(a)),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));
const BY_SLUG = new Map(HOSTS.map((h) => [h.slug, h]));
export const hostBySlug = (slug) => BY_SLUG.get(slug) || null;

// A name as compared: case and apostrophes folded ("D'Alessandro" in the
// schedule is "D’Alessandro" on xpn.org). One character for one, so a
// position found in the folded text is the same in the original.
export const foldName = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`]/g, "'");

// The hosts a show's host line names ("Kristen Kurtis & Bob Bumbera"), in its
// order. Pure.
export function hostsOfShow(show, hosts = HOSTS) {
  const line = foldName(show?.host);
  const at = (host) => line.indexOf(foldName(host.name));
  return hosts.filter((host) => at(host) >= 0).sort((a, b) => at(a) - at(b));
}
