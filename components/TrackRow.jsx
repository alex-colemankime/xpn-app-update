// A song: its row in a list, and the sheet of things to do with it.
import { Art, Icon } from "../ui.jsx";
import { songId } from "../favorites.js";
import { PLAYLIST_URL, appleMusicSearch, spotifySearch } from "../links.js";
import { SHOWS } from "../catalog.js";
import { playedAt } from "../nowplaying.js";
import { openShow, parseRoute, routeHash } from "../hooks/useRoute.js";
import { holdable, openHoldMenu } from "../hold.js";
import { MenuHead, MenuSave, shareFrom } from "./MenuItems.jsx";
import { SaveSong } from "./SaveButton.jsx";

// The song on the services listeners play it on: their search for it,
// which a phone hands to the app where it is installed (links.js).
const ELSEWHERE = [
  ["Spotify", spotifySearch],
  ["Apple Music", appleMusicSearch],
];

// A song's sheet, in order: Save, the song elsewhere, Share. A show's own
// segment in what played (a World Cafe session hour) isn't a song on those
// services: it offers the show.
function SongSheetItems({ track, stationLabel = "WXPN", close }) {
  const show = track.show && SHOWS[track.show];
  const shareSong = shareFrom(
    close,
    track.title,
    `${track.title} — ${track.artist}, heard on ${stationLabel}`,
    PLAYLIST_URL,
  );
  const query = `${track.title} ${track.artist || ""}`.trim();
  return (
    <>
      <MenuSave
        type="songs"
        item={{ ...track, id: songId(track) }}
        name={track.title}
        close={close}
      />
      {show ? (
        <a
          href={routeHash({ screen: parseRoute(window.location.hash).screen, showId: track.show })}
          // Through the router, as every show opens, so closing it steps
          // back rather than leaving an extra entry behind.
          onClick={(e) => {
            e.preventDefault();
            close();
            openShow(track.show);
          }}
        >
          View {show.name}
          <Icon name="chev" size={16} />
        </a>
      ) : (
        ELSEWHERE.map(([name, url]) => (
          <a key={name} href={url(query)} target="_blank" rel="noreferrer" onClick={close}>
            Open in {name}
            <Icon name="out" size={16} />
          </a>
        ))
      )}
      <button onClick={shareSong}>
        Share song
        <Icon name="shareAlt" size={16} />
      </button>
    </>
  );
}

// Opens it: a sheet from the bottom on phones; on wider screens it hangs
// from `from`, the row or button that opened it.
function openSongSheet(track, stationLabel, from) {
  openHoldMenu({
    label: `${track.title} by ${track.artist}`,
    from,
    render: (close) => (
      <>
        <MenuHead art={track.img} title={track.title} line={track.artist} />
        <SongSheetItems track={track} stationLabel={stationLabel} close={close} />
      </>
    ),
  });
}

// A song's press-and-hold: the same sheet a tap on its row opens.
const songHold = (track, stationLabel) => holdable((el) => openSongSheet(track, stationLabel, el));

// The "…" beside Listen's song: its sheet, hanging from the button.
export function SongMenu({ track, stationLabel = "WXPN", className = "icon-button" }) {
  return (
    <button
      className={className}
      aria-label={`More for ${track.title}`}
      aria-haspopup="dialog"
      onClick={(e) => openSongSheet(track, stationLabel, e.currentTarget)}
    >
      <Icon name="more" />
    </button>
  );
}

// A song in a list: the row itself opens the song's sheet (so does a
// press and hold), and its heart, at the end, saves it. `showTime` adds
// when it played, for the station's playlist; saved songs leave it out.
// `stationLabel` names the station it played on, for sharing.
export function TrackRow({ track, showTime = false, stationLabel }) {
  return (
    <div className="track-row">
      <button
        ref={songHold(track, stationLabel)}
        className="track-open"
        aria-haspopup="dialog"
        onClick={(e) => openSongSheet(track, stationLabel, e.currentTarget)}
      >
        {/* The station's playlist reads as a log: when it played first, in
            a column of its own, then the song. */}
        {showTime && <time className="track-time">{track.time ? playedAt(track) : ""}</time>}
        <Art src={track.img} loading="lazy" />
        <span>
          <strong>{track.title}</strong>
          <small className="track-meta">
            <span>{track.artist}</span>
          </small>
        </span>
      </button>
      <SaveSong track={track} />
    </div>
  );
}
