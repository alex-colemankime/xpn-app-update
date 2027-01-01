import { Art, Icon, heightVar } from "../ui.jsx";
import { SHOWS } from "../catalog.js";
import { STATION_ART } from "../assets.js";
import { stationWhen } from "../time.js";
import { isDonatePage, trackDonate } from "../links.js";
import { splitTitle } from "./OnAir.jsx";
import { dismissUpdate } from "../hooks/useStationUpdates.js";

// A hyphenated word ("listener-supported") kept on one line, so a line
// never ends on its hyphen.
function keepHyphenated(text) {
  // Words only (no addresses), and short ones, so nothing can overflow.
  return text.split(/(\b[\p{L}\p{N}']{1,16}(?:-[\p{L}\p{N}']{1,16})+\b)/u).map((part, i) =>
    i % 2 ? (
      <span key={i} className="nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

const liveArt = (live) => live.image || SHOWS[live.show]?.img || STATION_ART;
const trackHeight = heightVar("--banner-h");
// So the artwork gives Listen live its place on phones (.now-card).
const trackCard = heightVar("--live-card-h");
// Announced up to two hours ahead, so one just after midnight is tomorrow's.
const liveWhen = (live) => (live.state === "live" ? "Live now" : stationWhen(live.starts));

// Who is on, and under that the show it is.
function LiveTitle({ live }) {
  const [name, show] = splitTitle(live);
  return (
    <span className="station-banner-text">
      {name}
      {show && <small>{show}</small>}
    </span>
  );
}

// The line across the top of every screen. A live video takes it over while
// it is on; otherwise it carries the station's banner (a member drive).
// On Listen, the live card already says it, so the banner keeps to the
// station's message there.
export function StationBanner({ banner, live, liveDismissed, onWatch, onListenScreen = false }) {
  const showLive = live?.state === "live" && !liveDismissed && !onListenScreen;
  if (!showLive && !banner) return null;
  const item = showLive ? live : banner;
  const donate = !showLive && banner.action && isDonatePage(banner.action.url);
  return (
    <div
      className="station-banner"
      ref={trackHeight}
      data-kind={showLive ? "live" : "banner"}
      role="region"
      aria-label="From WXPN"
    >
      {showLive ? (
        // The whole band is the way in: one tap anywhere on it watches.
        <button className="station-banner-watch" onClick={() => onWatch(live)}>
          <span className="station-banner-live" aria-hidden="true">
            <i />
            Live
          </span>
          <LiveTitle live={live} />
          <span className="station-banner-go">
            Watch
            <Icon name="chev" size={16} />
          </span>
        </button>
      ) : (
        <p className="station-banner-text">{keepHyphenated(banner.text)}</p>
      )}
      {!showLive && banner.action && (
        <a
          className="station-banner-action"
          href={banner.action.url}
          target="_blank"
          rel="noreferrer"
          // On phones the header's Donate sits just above; one is enough.
          data-donate={donate || undefined}
          onClick={donate ? () => trackDonate("banner") : undefined}
        >
          {banner.action.label}
        </a>
      )}
      {item.dismissible && (
        <button
          className="icon-button station-banner-close"
          aria-label={`Dismiss: ${(showLive ? live.title : banner.text) || "this message"}`}
          onClick={() => dismissUpdate(item.id)}
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}

// On the Listen screen: the video to watch, from a little before it starts.
export function LiveCard({ live, onWatch }) {
  if (!live) return null;
  return (
    <section className="live-card" data-state={live.state} aria-label="Live video" ref={trackCard}>
      <Art src={liveArt(live)} alt="" />
      <div>
        <span className="eyebrow">
          {live.state === "live" && <i className="live-dot" aria-hidden="true" />}
          {liveWhen(live)}
        </span>
        <h2>{live.title}</h2>
        {live.text && <p>{live.text}</p>}
      </div>
      <button
        className={live.state === "live" ? "watch-button" : "secondary-button"}
        onClick={() => onWatch(live)}
      >
        <Icon name="play" size={17} />
        Watch
      </button>
    </section>
  );
}
