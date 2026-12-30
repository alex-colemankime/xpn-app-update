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

// The same key, small: a record of the album's ink with the mark on it, as in
// the mini player, on an episode in a list and in a story (styles/buttons.css,
// .disc). It is drawn in a button, or a row, that has the words.
export function Disc({ playing, busy, idle, ...rest }) {
  return (
    <span
      {...rest}
      className="disc"
      data-idle={idle || undefined}
      data-busy={busy || undefined}
      data-playing={playing || undefined}
      aria-hidden="true"
    >
      <Icon name={playing || busy ? "pause" : "play"} size={16} />
    </span>
  );
}
