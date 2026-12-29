import { Icon } from "../ui.jsx";

// A key that plays (styles/buttons.css, .record-key): a record with the play or
// pause mark on its label, then the key's words, if it has any.
export function RecordKey({ playing, busy, className = "", children, ...button }) {
  return (
    <button
      {...button}
      className={`record-key ${className}`}
      data-busy={busy || undefined}
      data-playing={playing || undefined}
    >
      <span className="record">
        <Icon name={playing || busy ? "pause" : "play"} />
      </span>
      {children}
    </button>
  );
}
