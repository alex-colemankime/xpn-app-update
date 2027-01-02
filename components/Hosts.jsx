import { SHOWS, onAirAt, untilLabel } from "../catalog.js";
import { HOSTS, foldName, hostsOfShow } from "../hosts.js";
import { counted } from "../text.js";
import { Art, NoMatches } from "../ui.jsx";
import { useNow } from "../hooks/useNow.js";
import { HostLine } from "./HostSheet.jsx";

const showNames = (host) => host.shows.map((id) => SHOWS[id]?.name).filter(Boolean);
// Their photo, or with none their main show's artwork.
const photoOf = (host) => host.img || SHOWS[host.shows[0]]?.img;
const longest = (words) => Math.max(...words.map((word) => word.length));

// Shows › Hosts: who is on the air now, large, then every host by name.
export function HostsView({ query, onOpenHost, onClearQuery }) {
  const q = foldName(query.trim());
  const found = HOSTS.filter((host) =>
    foldName(`${host.name} ${showNames(host).join(" ")}`).includes(q),
  );
  return (
    <>
      {/* Only in answer to a search, as in Shows' other views. */}
      <p className="sr-only" role="status">
        {q ? counted(found.length, "matching hosts") : ""}
      </p>
      {!q && <OnNow onOpenHost={onOpenHost} />}
      {found.length ? (
        <>
          {!q && <h2 className="hosts-title">All hosts</h2>}
          <div className="host-wall">
            {found.map((host) => (
              <HostCard key={host.slug} host={host} query={q} onOpen={onOpenHost} />
            ))}
          </div>
        </>
      ) : (
        <NoMatches title="No hosts found" onClear={onClearQuery}>
          Try a different host or show name.
        </NoMatches>
      )}
    </>
  );
}

// One host fills the row beside their name; two or three share it. A show
// with no host (overnight) leaves this out.
function OnNow({ onOpenHost }) {
  const onAir = onAirAt(new Date(useNow()));
  const hosts = hostsOfShow(onAir?.show);
  if (!hosts.length) return null;
  const next = onAirAt(new Date(onAir.endsAt + 60000))?.show;
  // The names are as large as the longest of them allows (styles/hosts.css).
  // One name may take two lines; several take a line each.
  const names = hosts.map((host) => host.name);
  const letters = longest(names.length > 1 ? names : names[0].split(" "));
  return (
    <section className="host-lead" aria-labelledby="hosts-on-now">
      <div className="host-lead-photos">
        {hosts.map((host) => (
          // The name beside it does the same, for the keyboard and screen readers.
          <button
            key={host.slug}
            className={host.img ? undefined : "show-art"}
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => onOpenHost(host.slug)}
          >
            <Art src={photoOf(host)} />
          </button>
        ))}
      </div>
      <div className="host-lead-text">
        <h2 id="hosts-on-now">On now</h2>
        <div className="host-lead-names" style={{ "--letters": letters }}>
          {hosts.map((host) => (
            <button key={host.slug} onClick={() => onOpenHost(host.slug)}>
              {host.name}
            </button>
          ))}
        </div>
        <p>
          {onAir.show.name}, {untilLabel(onAir)}
        </p>
        {next?.host && (
          <p className="host-lead-next">
            Next: <HostLine show={next} onOpenHost={onOpenHost} />, {next.name}
          </p>
        )}
      </div>
    </section>
  );
}

// The first name over the rest, so every name in the wall has the same shape,
// then the show a search found them by, or their main one.
function HostCard({ host, query, onOpen }) {
  const [first, ...rest] = host.name.split(" ");
  const shows = showNames(host);
  return (
    <button className="host-card" onClick={() => onOpen(host.slug)}>
      <Art src={photoOf(host)} loading="lazy" />
      <strong>
        {first} <br />
        {rest.join(" ")}
      </strong>
      <small>{shows.find((show) => foldName(show).includes(query)) || shows[0] || host.when}</small>
    </button>
  );
}
