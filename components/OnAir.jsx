import { SHOWS, untilLabel } from "../catalog.js";
import { Art, Icon, StationMark, heightVar } from "../ui.jsx";

// Its hosts can take two lines, and a live video's name two more: on phones the
// artwork gives them up, not Listen live (styles/responsive.css, .now-card).
const rowHeight = heightVar("--show-h");

// The live video, when it belongs to the show on the air now (Free at Noon
// during Free at Noon): then the on-air row carries it, rather than a second
// card saying the same thing.
export const videoOfShow = (live, onAirNow) =>
  live?.state === "live" && onAirNow && live.show === onAirNow.show.id ? live : null;

// "Free at Noon: Dawes" as who it is and which show: the name has the line, and the
// show goes under it. A title that isn't the show's stays whole.
export function splitTitle({ title, show }) {
  const name = SHOWS[show]?.name;
  return name && title.startsWith(`${name}: `) ? [title.slice(name.length + 2), name] : [title, ""];
}

// Who is on the air right now, from the FM schedule. Radio is its hosts, so
// this leads the screen: the show's artwork, its name and who hosts it.
// Tapping opens the show; during the show's live video, the row names the
// session and offers Watch. XPN2 and Homegrown have no schedule: the row says
// what they are, so the stations under it stay put as they change.
export function OnAir({ station, onAirNow, onOpenShow, live, onWatch }) {
  if (!onAirNow)
    return (
      <div className="on-air" ref={rowHeight}>
        <StationMark station={station} />
        <span className="on-air-show">{station.tagline}</span>
      </div>
    );
  const { show } = onAirNow;
  const video = videoOfShow(live, onAirNow);
  const [name, line] = video ? splitTitle(video) : [show.name, show.host];
  return (
    <div className="on-air" data-video={video ? "" : undefined} ref={rowHeight}>
      <button className="on-air-open" onClick={() => onOpenShow(show.id)}>
        <Art className="on-air-art" src={show.img} alt="" />
        <span className="on-air-text">
          <span className="on-air-label">
            <span>On air</span> {untilLabel(onAirNow)}
          </span>
          <span className="on-air-show">{name}</span>
          {line && <span className="on-air-host">{line}</span>}
          {video?.text && <span className="on-air-host on-air-venue">{video.text}</span>}
        </span>
        {!video && <Icon name="chev" size={18} />}
        <span className="sr-only">Show details</span>
      </button>
      {video && (
        <button className="watch-button" onClick={() => onWatch(video)}>
          <Icon name="play" size={14} />
          Watch
          <span className="sr-only"> the live video</span>
        </button>
      )}
    </div>
  );
}
