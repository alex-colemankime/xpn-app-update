import { Art, Wordmark } from "../ui.jsx";

// What the alarm wakes you to: the show on at that time, or the station.
export function AlarmShow({ show, station, className = "" }) {
  return (
    <div className={`alarm-show ${className}`}>
      {show ? (
        <Art src={show.img} alt="" />
      ) : (
        <span className="alarm-show-mark" style={{ "--letters": station.mark.length }}>
          <Wordmark text={station.mark} />
        </span>
      )}
      <div>
        <strong>{show ? show.name : station.label}</strong>
        <span>{show?.host || station.tagline}</span>
      </div>
    </div>
  );
}
