// A song: its row in a list, and the sheet of things to do with it.
import { useState } from "react";
import { Art, Icon } from "../ui.jsx";
import { songId } from "../favorites.js";
import { PLAYLIST_URL, appleMusicSearch, spotifySearch } from "../links.js";
import { SHOWS } from "../catalog.js";
import { STREAMS } from "../streams.js";
import { playedAt, titleText } from "../nowplaying.js";
import { openShow, parseRoute, routeHash } from "../hooks/useRoute.js";
import { holdable, openHoldMenu } from "../hold.js";
import { archiveSearching, episodeAt, useArchive } from "../archive.js";
import { playEpisode } from "../episode-player.js";
import { useFeatures } from "../features.js";
import { MenuHead, MenuItem, MenuSave, shareFrom } from "./MenuItems.jsx";
import { SaveSong } from "./SaveButton.jsx";

// The song on the services listeners play it on: their search for it,
// which a phone hands to the app where it is installed (links.js). Each has
// its own mark, and its own wording ("on", as both ask).
const ELSEWHERE = [
  ["Spotify", spotifySearch, "spotify"],
  ["Apple Music", appleMusicSearch, "appleMusic"],
];

// What sharing a song says, from its sheet or the mini player. A song saved
// before the app kept its station names none.
export const songShare = (track, stationLabel) => [
  track.title,
  `${track.title} — ${track.artist}${stationLabel ? `, heard on ${stationLabel}` : ""}`,
  PLAYLIST_URL,
];

// A song's sheet, in order: Save, the song elsewhere, Share. A show's own
// segment in what played (a World Cafe session hour) isn't a song on those
// services: it offers the show.
function SongSheetItems({ track, stationLabel, close }) {
  const show = track.show && SHOWS[track.show];
  const shareSong = shareFrom(close, ...songShare(track, stationLabel));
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
          <Icon name="tabShows" size={22} />
          View {show.name}
        </a>
      ) : (
        ELSEWHERE.map(([name, url, icon]) => (
          <a key={name} href={url(query)} target="_blank" rel="noreferrer" onClick={close}>
            <Icon name={icon} size={22} />
            Listen on {name}
          </a>
        ))
      )}
      <button onClick={shareSong}>
        <Icon name="shareAlt" size={22} />
        Share song
      </button>
      {/* The archive is WXPN's shows only: a song on another station at the
          same hour isn't in them. */}
      {stationLabel === "WXPN" && <ListenInArchive track={track} close={close} />}
    </>
  );
}

// When the broadcast a song played in is in the archive: play it from that
// song, as the Program Guide's episodes open to their songs. Opening the
// sheet loads the archive if no screen has yet. Keep one row in the same
// position while the lookup is pending so the menu cannot shift under a tap.
function ListenInArchive({ track, close }) {
  return useFeatures().archive ? <ArchiveChoice track={track} close={close} /> : null;
}
function ArchiveChoice({ track, close }) {
  const archive = useArchive();
  const found = episodeAt(archive.episodes, track.at);
  const searching = archiveSearching(archive);
  const [reserved] = useState(() => Boolean(found) || (searching && Number.isFinite(track.at)));
  if (!reserved) return null;
  if (!found)
    return (
      <button disabled>
        <Icon name="play" size={22} />
        {searching
          ? "Checking archive…"
          : archive.complete
            ? "Not in archive"
            : "Archive unavailable"}
      </button>
    );
  const show = SHOWS[found.episode.show]?.name || "the archive";
  return (
    <MenuItem
      icon="play"
      onClick={() => {
        close();
        playEpisode(found.episode, found.from);
      }}
    >
      Hear it in {show}
    </MenuItem>
  );
}

// Opens it: a sheet from the bottom on phones; on wider screens it hangs
// from `from`, the row or button that opened it.
function openSongSheet(track, stationLabel = STREAMS[track.streamId]?.label, from) {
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
export function SongMenu({ track, stationLabel, className = "icon-button" }) {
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
// `stationLabel` names the station it played on, for sharing and the archive; a
// saved song knows its own.
export function TrackRow({ track, showTime = false, stationLabel }) {
  const time = showTime && playedAt(track);
  return (
    <div className="track-row">
      <button
        ref={songHold(track, stationLabel)}
        className="track-open"
        aria-haspopup="dialog"
        onClick={(e) => openSongSheet(track, stationLabel, e.currentTarget)}
      >
        <Art src={track.img} loading="lazy" />
        <span>
          <strong>{titleText(track.title)}</strong>
          <small className="track-meta">
            {[track.artist, time].filter(Boolean).join("\u00a0· ")}
          </small>
        </span>
      </button>
      <SaveSong track={track} />
    </div>
  );
}
