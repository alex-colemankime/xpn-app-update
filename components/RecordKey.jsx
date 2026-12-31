import { Icon } from "../ui.jsx";

// The key that plays the station (styles/buttons.css, .record-key): a record with the play or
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

// The same key, small: a record of the album's ink with a mark that fills about
// 40% of it, on an episode wherever it is and in a story (styles/buttons.css,
// .disc); in the mini player, only the mark (styles/player-bar.css). It is drawn in a button, or a row, that has the words.
export function Disc({ playing, busy, idle, size = 26, ...rest }) {
  return (
    <span
      {...rest}
      className="disc"
      data-idle={idle || undefined}
      data-busy={busy || undefined}
      data-playing={playing || undefined}
      aria-hidden="true"
    >
      <Icon name={playing || busy ? "pause" : "play"} size={size} />
    </span>
  );
}
