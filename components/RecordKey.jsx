import { Icon } from "../ui.jsx";

// A key that plays, as a record (styles/buttons.css, .record-key): the play or
// pause mark on the label in its middle, then its words, if it has any.
export function RecordKey({ playing, busy, className = "", children, ...button }) {
  return (
    <button
      {...button}
      className={`record-key ${className}`}
      data-busy={busy || undefined}
      data-playing={playing || undefined}
    >
      <span className="record-label">
        <Icon name={playing || busy ? "pause" : "play"} />
      </span>
      {children}
    </button>
  );
}
