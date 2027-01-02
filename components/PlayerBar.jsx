import { setVolume, togglePlayback, VOLUME_SETTABLE } from "../player.js";
import { Icon, Art, StationMark } from "../ui.jsx";
import { SaveButton, SaveSong } from "./SaveButton.jsx";
import { OverflowLine } from "./OverflowLine.jsx";
import { Disc } from "./RecordKey.jsx";
import { usePlayer, useVolume } from "../hooks/usePlayer.js";
import { CAST_KIND, CAST_NAME, NATIVE_CAST } from "../cast.js";
import { playbackText } from "../playback-text.js";
import { useLiveSong } from "../nowplaying.js";
import { clockTime, compactLength } from "../time.js";
import {
  closeEpisode,
  episodeProblem,
  resumeEpisode,
  pauseEpisode,
  useAudioFocus,
  useEpisodePlayer,
} from "../episode-player.js";
import { EpisodeScrubber, savedEpisodeItem } from "./Archive.jsx";
import { usePullUp } from "../hooks/usePullUp.js";
import { isMini, openFullPlayer, openOutput } from "../player-sheets.js";
import { stageVars, useHeldTint } from "../art-tint.js";

// The bar's colors, from the artwork playing (styles/player-bar.css).
function useBarTint(art) {
  const tint = useHeldTint(art || null);
  return tint ? { "data-tinted": "", style: stageVars(tint) } : {};
}

// The mini player's color and shade, cast softly on what is under it, behind the tabs: the
// same on every screen, however little of the page is there (styles/glass.css).
function Glow({ tint }) {
  return <span {...tint} className="player-glow" aria-hidden="true" />;
}

// The volume slider, where the device lets the app set it (not on iPhone,
// where only the hardware buttons can), here and on Listen's stage.
export function PlayerVolume() {
  const volume = useVolume();
  return (
    <label className="player-volume">
      <Icon name="volume" size={19} />
      <input
        aria-label="Volume"
        type="range"
        className="slim-range"
        min="0"
        max="100"
        value={volume}
        onChange={(e) => setVolume(+e.target.value)}
        style={{ "--fill": `${volume}%` }}
      />
    </label>
  );
}

// The mini player opens full size; a laptop's bar has it all already, and leads
// to the page of what is playing.
const openFull = (page) => () => (isMini() ? openFullPlayer() : page());

// AirPlay or Cast (cast.js), where the device has it: at the bar's far edge
// on laptops, before the heart in the mini player.
export function CastButton({ onClick }) {
  if (!CAST_KIND) return null;
  return (
    <button
      className="icon-button player-cast"
      aria-label={CAST_NAME}
      title={CAST_NAME}
      onClick={onClick}
    >
      <Icon name="output" size={22} />
    </button>
  );
}

// The bar while an archive episode has it: play, the episode (tap to open
// it), and on laptops the scrubber and a close key that gives the bar back to the
// station; the mini player has how far it is under its words, and the rest is full
// size (FullPlayer.jsx).
function EpisodeBar({ onOpenEpisode }) {
  const state = useEpisodePlayer();
  const { episode, status, position, duration } = state;
  const problem = episodeProblem(state);
  const busy = status === "loading";
  const playing = status === "playing" || busy;
  const left = duration ? Math.max(0, duration - position) : 0;
  const tint = useBarTint(episode.image);
  const pull = usePullUp();
  const cast = () => openOutput("episode");
  return (
    <>
      <Glow tint={tint} />
      <footer
        ref={pull}
        {...tint}
        className="player-bar"
        data-source="episode"
        data-playing={playing || undefined}
        aria-label="Archive player"
      >
        <span className="dust" aria-hidden="true" />
        <button
          className="player-play"
          onClick={() => (playing ? pauseEpisode() : resumeEpisode())}
          aria-label={`${playing ? "Pause" : problem ? "Try again:" : "Play"} ${episode.title}`}
        >
          <Disc playing={playing} busy={busy} />
        </button>
        <div className="player-now">
          <button className="player-track" onClick={openFull(() => onOpenEpisode(episode))}>
            <span className="sr-only">Open episode: </span>
            <Art src={episode.image} />
            <span>
              <strong>{episode.title}</strong>
              <small>
                {problem || episode.showName}
                {!problem &&
                  (status === "ended" ? " · Played" : left ? ` · ${compactLength(left)} left` : "")}
                <span className="sr-only">
                  , {clockTime(position)} of {clockTime(duration)}
                </span>
              </small>
            </span>
          </button>
          {!NATIVE_CAST && <CastButton onClick={cast} />}
          <SaveButton
            type="episodes"
            item={savedEpisodeItem(episode)}
            name={`${episode.showName}, ${episode.title}`}
          />
        </div>
        <div className="player-seek">
          <EpisodeScrubber episode={episode} />
        </div>
        {(VOLUME_SETTABLE || CAST_KIND) && (
          <div className="player-utilities">
            {VOLUME_SETTABLE && <PlayerVolume />}
            {/* Android casts the live stations only (cast.js). */}
            {!NATIVE_CAST && <CastButton onClick={cast} />}
          </div>
        )}
        <button
          className="icon-button player-close"
          aria-label="Close the episode and return to the station"
          onClick={closeEpisode}
        >
          <Icon name="close" size={18} />
        </button>
        <span className="player-progress" aria-hidden="true">
          <span style={{ scale: `${duration ? Math.min(1, position / duration) : 0} 1` }} />
        </span>
      </footer>
    </>
  );
}

// The persistent player along the bottom of every screen.
//   - Phones and tablets: a mini player floating over the page, the song, then
//     where it plays, its heart, and play at the end. Tapped or pulled up, it is
//     the full one (FullPlayer.jsx).
//   - Laptops: a bar under the content, lined up with the page. Play leads the
//     song it plays (a live station has no skip or seek, so a lone button in
//     the middle would only float there), then the heart; the volume and output
//     sit at the far edge.
export function PlayerBar(props) {
  const focus = useAudioFocus();
  const { episode } = useEpisodePlayer();
  if (focus === "episode" && episode) return <EpisodeBar onOpenEpisode={props.onOpenEpisode} />;
  return <LiveBar {...props} />;
}

function LiveBar({ playlist, onOpen }) {
  const player = usePlayer();
  const current = useLiveSong(playlist);
  const { station, playing, connecting, status, casting } = player;
  const volume = VOLUME_SETTABLE && !casting;
  const text = playbackText(player);
  // Live needs no tag: the pause key says it is playing, and the artist
  // keeps the whole line. While the stream connects or is lost, that line
  // says so instead, in the same quiet type, so nothing shifts.
  const trouble = connecting
    ? `${text.badge}…`
    : ["error", "blocked"].includes(status)
      ? text.badge
      : "";
  const tint = useBarTint(current?.img);
  const pull = usePullUp();
  return (
    <>
      <Glow tint={tint} />
      <footer ref={pull} {...tint} className="player-bar" aria-label="Radio player">
        <span className="dust" aria-hidden="true" />
        <button className="player-play" onClick={togglePlayback} aria-label={text.label}>
          <Disc playing={playing} busy={connecting} />
        </button>
        <div className="player-now">
          <button className="player-track" onClick={openFull(onOpen)}>
            <span className="sr-only">Open the player: </span>
            {current?.img ? <Art src={current.img} /> : <StationMark station={station} />}
            <span>
              <strong>{current?.title || station.label}</strong>
              <small data-state={trouble ? status : undefined}>
                {trouble ||
                  (current ? (
                    playing ? (
                      <OverflowLine key={current.artist}>{current.artist}</OverflowLine>
                    ) : (
                      `${station.label} · Listen live`
                    )
                  ) : (
                    station.tagline
                  ))}
                {current && !trouble && <span className="sr-only">, {station.label}</span>}
              </small>
            </span>
          </button>
          <CastButton onClick={() => openOutput()} />
          {current && <SaveSong track={current} />}
        </div>
        {(volume || CAST_KIND) && (
          <div className="player-utilities">
            {volume && <PlayerVolume />}
            <CastButton onClick={() => openOutput()} />
          </div>
        )}
      </footer>
    </>
  );
}
