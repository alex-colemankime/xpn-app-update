import { useEffect, useRef, useSyncExternalStore } from "react";
import { stageVars, useHeldTint } from "../art-tint.js";
import { CAST_KIND, CAST_NAME, NATIVE_CAST } from "../cast.js";
import { onAirAt } from "../catalog.js";
import {
  closeEpisode,
  episodeProblem,
  toggleEpisode,
  useAudioFocus,
  useEpisodePlayer,
} from "../episode-player.js";
import { openHoldMenu } from "../hold.js";
import { useNow } from "../hooks/useNow.js";
import { useOutput, usePlayer } from "../hooks/usePlayer.js";
import { sheetControls, useSheetDrag } from "../hooks/useSheetDrag.js";
import { titleText, useLiveSong } from "../nowplaying.js";
import { playbackText, statusLine } from "../playback-text.js";
import { togglePlayback } from "../player.js";
import { closeFullPlayer, fullPlayer, openOutput } from "../player-sheets.js";
import { Art, Icon, Wordmark, share, useModal } from "../ui.jsx";
import { EpisodeScrubber, savedEpisodeItem, shareArgs } from "./Archive.jsx";
import { MenuHead, MenuItem, shareFrom } from "./MenuItems.jsx";
import { OverflowLine } from "./OverflowLine.jsx";
import { Disc, RecordKey } from "./RecordKey.jsx";
import { SaveButton, SaveSong } from "./SaveButton.jsx";
import { Toast } from "./Toast.jsx";
import { SongMenu, songShare } from "./TrackRow.jsx";

// The mini player, full size: what is playing with its artwork large, Listen live's
// own key, and under it where it plays, Share, and the way to the page it is
// on. It comes out of the mini player and goes back into it, by a finger
// (hooks/usePullUp.js, hooks/useSheetDrag.js) or, tapped, on its own. The
// station's has no progress, skip or shuffle: it is live. Choosing a station
// and what played before stay on Listen.
export function FullPlayer({ playlist, onListen, onOpenEpisode }) {
  const how = useSyncExternalStore(fullPlayer.subscribe, fullPlayer.getSnapshot, () => null);
  const focus = useAudioFocus();
  const { episode } = useEpisodePlayer();
  if (!how) return null;
  const on = focus === "episode" && episode;
  // One stage for both, so going from an episode back to the station changes
  // what is on it and it stays where it is.
  return (
    <Player
      how={how}
      playlist={playlist}
      episode={on ? episode : null}
      onListen={onListen}
      onOpenEpisode={onOpenEpisode}
    />
  );
}

function Player({ how, playlist, episode, onListen, onOpenEpisode }) {
  // Navigation consumes the player history entry itself, including when
  // Listen is already open. A second Back would leave the destination.
  const live = useLiveStage(playlist, onListen);
  const archived = useEpisodeStage(episode, () => onOpenEpisode(episode));
  return <Stage how={how} {...(archived || live)} />;
}

function useLiveStage(playlist, onOpen) {
  const player = usePlayer();
  const { station, streamId, playing, connecting } = player;
  const now = useNow();
  const song = useLiveSong(playlist);
  const text = playbackText(player);
  const onAir = streamId === "xpn" ? onAirAt(new Date(now)) : null;
  return {
    from: onAir ? onAir.show.name : station.label,
    playing,
    img: song?.img,
    cover: song?.img ? (
      <Art src={song.img} alt={`${song.album || song.title} — ${song.artist}`} />
    ) : (
      <div className="station-art" style={{ "--letters": station.mark.length }}>
        <strong>
          <Wordmark text={station.mark} />
        </strong>
      </div>
    ),
    more: song && <SongMenu track={song} stationLabel={station.label} />,
    title: titleText(song?.title || station.label),
    line: song?.artist || station.tagline,
    heart: song && <SaveSong track={song} />,
    status: statusLine(player, playlist),
    play: (
      <RecordKey className="hero-play" playing={playing} busy={connecting} onClick={togglePlayback}>
        <span className="record-words">{text.button}</span>
        <span className="sr-only">, {text.hint || station.label}</span>
      </RecordKey>
    ),
    output: CAST_KIND && <OutputKey source="live" />,
    what: song && songShare(song, station.label),
    openLabel: "Recently played, on Listen live",
    onOpen: station.songFeed ? onOpen : null,
  };
}

function useEpisodeStage(episode, onOpen) {
  const state = useEpisodePlayer();
  const { status } = state;
  if (!episode) return null;
  const problem = episodeProblem(state);
  const busy = status === "loading";
  const playing = status === "playing";
  const menu = (from) =>
    openHoldMenu({
      label: `${episode.showName}, ${episode.title}`,
      from,
      render: (done) => {
        const then = (act) => () => {
          done();
          act();
        };
        return (
          <>
            <MenuHead art={episode.image} title={episode.title} line={episode.showName} />
            <MenuItem icon="list" onClick={then(onOpen)}>
              About this episode
            </MenuItem>
            <MenuItem icon="shareAlt" onClick={shareFrom(done, ...shareArgs(episode))}>
              Share episode
            </MenuItem>
            <MenuItem icon="onAir" onClick={then(closeEpisode)}>
              Close it and go back to live
            </MenuItem>
          </>
        );
      },
    });
  return {
    from: "From the archive",
    returnLive: closeEpisode,
    status: problem,
    playing,
    img: episode.image,
    cover: <Art src={episode.image} />,
    more: (
      <button
        className="icon-button"
        aria-label={`More for ${episode.title}`}
        aria-haspopup="dialog"
        onClick={(e) => menu(e.currentTarget)}
      >
        <Icon name="more" />
      </button>
    ),
    title: episode.showName,
    line: episode.title,
    heart: (
      <SaveButton
        type="episodes"
        item={savedEpisodeItem(episode)}
        name={`${episode.showName}, ${episode.title}`}
      />
    ),
    seek: <EpisodeScrubber episode={episode} />,
    play: (
      <button
        className="round-play"
        aria-label={`${playing || busy ? "Pause" : problem ? "Try again" : "Play"}, ${episode.title}`}
        onClick={() => toggleEpisode(episode)}
      >
        <Disc playing={playing} busy={busy} size={46} />
      </button>
    ),
    // Android casts the live stations only (cast.js).
    output: CAST_KIND && !NATIVE_CAST && <OutputKey source="episode" />,
    what: shareArgs(episode),
    openLabel: "About this episode",
    onOpen,
  };
}

// Where it plays, and the way to change it.
function OutputKey({ source }) {
  const { name, away } = useOutput();
  return (
    <button
      className="full-output"
      data-away={away || undefined}
      aria-label={`${CAST_NAME}. Playing on: ${name}`}
      aria-haspopup="dialog"
      onClick={() => openOutput(source)}
    >
      <Icon name="output" size={24} />
      <span>{name}</span>
    </button>
  );
}

// One drawing for both, top to bottom.
function Stage(s) {
  const ref = useRef(null);
  const drag = useSheetDrag();
  const tint = useHeldTint(s.img || null);
  useModal(ref, ".full-title");
  const rise = s.how === "tap";
  // Once it is open (useModal, before this one), it comes from the top of the
  // mini player, and goes back there.
  useEffect(() => {
    const sheet = ref.current;
    const bars = [...document.querySelectorAll(".player-bar")];
    const top = bars.at(-1)?.getBoundingClientRect().top || window.innerHeight;
    sheet.style.setProperty("--away", String(Math.min(1, top / window.innerHeight)));
    if (!rise) return;
    const moves = sheetControls(sheet);
    moves.place(moves.away());
    const frame = requestAnimationFrame(() => moves.settle());
    return () => cancelAnimationFrame(frame);
  }, [rise]);
  // From an episode to the station, the key that had the focus is gone: it goes
  // to the title, as when the player opens.
  const archived = Boolean(s.seek);
  useEffect(() => {
    ref.current.querySelector(".full-title").focus({ preventScroll: true });
  }, [archived]);
  // Down into the mini player, unless a finger has just taken it there.
  const leave = () => {
    const moves = sheetControls(ref.current);
    if (moves.gone()) closeFullPlayer();
    else moves.leave();
  };
  return (
    <dialog
      ref={(el) => {
        ref.current = el;
        return drag(el);
      }}
      className="full-player"
      data-anywhere=""
      data-playing={s.playing || undefined}
      data-tinted={tint ? "" : undefined}
      style={tint ? stageVars(tint) : undefined}
      aria-label="Player"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
    >
      <span className="dust" aria-hidden="true" />
      <div className="full-head">
        <button className="icon-button" onClick={leave} aria-label="Close the player">
          <Icon name="chevD" size={26} />
        </button>
        {s.returnLive ? (
          <button className="full-return" onClick={s.returnLive} aria-label="Return to live radio">
            Back to live
          </button>
        ) : (
          <p>{s.from}</p>
        )}
        {s.more || <span />}
      </div>
      <div className="full-art">{s.cover}</div>
      <div className="full-foot">
        <div className="full-song">
          <div>
            <h2 className="full-title" tabIndex={-1}>
              {s.title}
            </h2>
            {s.seek ? (
              <p>{s.line}</p>
            ) : (
              <OverflowLine as="p" key={s.line}>
                {s.line}
              </OverflowLine>
            )}
          </div>
          {s.heart}
        </div>
        <div className="full-controls" data-seek={s.seek ? "" : undefined}>
          {s.seek}
          {s.play}
        </div>
        {(!s.seek || s.status) && (
          <p className="full-status" role="status">
            {s.status}
          </p>
        )}
        <div className="full-more">
          {s.output}
          <span className="full-keys">
            {s.what && (
              <button className="icon-button" aria-label="Share" onClick={() => share(...s.what)}>
                <Icon name="shareAlt" size={22} />
              </button>
            )}
            {s.onOpen && (
              <button className="icon-button" aria-label={s.openLabel} onClick={s.onOpen}>
                <Icon name="list" size={22} />
              </button>
            )}
          </span>
        </div>
      </div>
      <Toast inModal />
    </dialog>
  );
}
