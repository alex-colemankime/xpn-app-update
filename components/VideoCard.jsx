import { Art } from "../ui.jsx";
import { MenuHead, MenuItem, MenuSave } from "./MenuItems.jsx";
import { holdable, openHoldMenu } from "../hold.js";
import { savedVideoItem } from "../videos.js";
import { clockTime, lengthLabel, shortDay } from "../time.js";

// One video: its poster with the length on it, then who and what; the whole
// card plays it, as on any video service, so no play badge sits on the
// picture. The hero is the same card, larger, for the newest video.
// `within`: the show whose page this is on, left out of each video's line.
// `date` false leaves out when it was posted (Discover › Watch, newest first).
export function VideoCard({ video, onWatch, hero = false, date = true, within = "" }) {
  const label = [video.artist, video.detail, lengthLabel(video.duration)]
    .filter(Boolean)
    .join(", ");
  const title = video.artist || video.detail;
  const detail = within ? video.detail.replace(`${within} · `, "") : video.detail;
  // Press and hold: watch it, or save it.
  const hold = holdable(() =>
    openHoldMenu({
      label: title,
      render: (close) => (
        <>
          <MenuHead art={video.poster} title={title} line={video.artist && video.detail} />
          <MenuItem
            icon="play"
            onClick={() => {
              close();
              onWatch(video);
            }}
          >
            Watch
          </MenuItem>
          <MenuSave type="videos" item={savedVideoItem(video)} name={title} close={close} />
        </>
      ),
    }),
  );
  return (
    <button
      ref={hold}
      className={`video-card ${hero ? "video-hero" : ""}`}
      onClick={() => onWatch(video)}
      aria-label={`Play ${label}`}
    >
      <span className="video-thumb">
        <Art src={video.poster} alt="" loading={hero ? "eager" : "lazy"} />
        {video.duration && (
          <span className="video-length" aria-hidden="true">
            {clockTime(video.duration)}
          </span>
        )}
      </span>
      <span className="video-text" aria-hidden="true">
        <strong>{video.artist || video.detail}</strong>
        {video.artist && <small>{detail}</small>}
        {date && video.published && (
          <small className="video-date">{shortDay(video.published)}</small>
        )}
      </span>
    </button>
  );
}

// Placeholders while videos or stories load: the one that leads, then rows of
// a `kind`.
export function SkeletonCards({ label, lead = true, kind = "" }) {
  const card = (type, i) => (
    <span className={`video-card ${type}`} aria-hidden="true" key={i}>
      <span className="video-thumb skeleton-block" />
      <span className="skeleton-lines">
        <span className="skeleton-block skeleton-line" />
        <span className="skeleton-block skeleton-line" />
      </span>
    </span>
  );
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      {lead && card("video-hero")}
      <div className="video-grid">{[0, 1, 2, 3, 4, 5].map((i) => card(kind, i))}</div>
    </div>
  );
}
