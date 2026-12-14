import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useArtTintState } from "../art-tint.js";
import { selectStream, togglePlayback } from "../player.js";
import { STATION_OPTIONS } from "../streams.js";
import { refreshPlaylist, useLiveSong } from "../nowplaying.js";
import { onAirAt } from "../catalog.js";
import { playbackText, statusLine } from "../playback-text.js";
import { Icon, Art, MoreButton, Wordmark, Segmented, SkeletonList } from "../ui.jsx";
import { HeartBloom, heartSong, SaveSong, SongMenu, TrackRow } from "../components/MusicRows.jsx";
import { OnAir, videoOfShow } from "../components/OnAir.jsx";
import { SleepTimer } from "../components/SleepTimer.jsx";
import { LiveCard } from "../components/StationUpdates.jsx";
import { CAST_KIND, CAST_NAME } from "../cast.js";
import { usePlayer, chooseAudioOutput } from "../hooks/usePlayer.js";
import { useHeroVisibility } from "../hooks/useHeroVisibility.js";
import { useNow } from "../hooks/useNow.js";
import { useDoubleTap } from "../hooks/useDoubleTap.js";
import { PLAYLIST_URL } from "../links.js";
import { PullToRefresh } from "../components/PullToRefresh.jsx";

const RECENT_PREVIEW = 6;
const RECENT_MAX = 50;

// A double tap on the artwork hearts the song, and a heart blooms over it
// in the song's own heart color (MusicRows.jsx, HeartBloom).
function useDoubleTapHeart(song) {
  const [bloom, setBloom] = useState(0);
  const onPointerUp = useDoubleTap(() => {
    if (!song) return;
    heartSong(song);
    setBloom((n) => n + 1);
  });
  return { bloom, onPointerUp, onBloomEnd: () => setBloom(0) };
}

// Keep the last wash on the Listen stage while reading the next cover.
// Artwork with no color, no song, and leaving Listen clear the wash.
function useArtWash(art) {
  const { tint, known } = useArtTintState(art || null);
  const wash = tint?.wash || null;
  useEffect(() => {
    if (!known) return; // still reading the new artwork: keep what's shown
    const root = document.documentElement;
    if (!wash) {
      plainPage();
      return;
    }
    root.style.setProperty("--wash-bg-light", wash.light);
    root.style.setProperty("--wash-bg-dark", wash.dark);
    root.dataset.artWash = "";
  }, [known, wash]);
  useEffect(() => plainPage, []);
}
function plainPage() {
  const root = document.documentElement;
  delete root.dataset.artWash;
  root.style.removeProperty("--wash-bg-light");
  root.style.removeProperty("--wash-bg-dark");
}

function NowPlaying({ playlist, onOpenShow, live, onWatch }) {
  const player = usePlayer();
  const { station, streamId, playing, connecting } = player;
  const now = useNow();
  // Only a fresh report is presented as playing; an old one waits in
  // Recently played.
  const current = useLiveSong(playlist);
  useArtWash(current?.img);
  const text = playbackText(player);
  const heart = useDoubleTapHeart(current);
  const playButton = useRef(null);
  useHeroVisibility(playButton);
  // The FM schedule only describes WXPN; XPN2 and Homegrown have none.
  const onAirNow = streamId === "xpn" ? onAirAt(new Date(now)) : null;
  // Keyed on the song, so a new song fades in rather than snapping.
  const songKey = current ? `${current.date}-${current.time}-${current.title}` : streamId;

  return (
    <section className="now-card" aria-label="Current song" data-playing={playing || undefined}>
      <OnAir onAirNow={onAirNow} onOpenShow={onOpenShow} live={live} onWatch={onWatch} />
      <div className="now-stage">
        <div className="now-art" key={`art-${songKey}`} onPointerUp={heart.onPointerUp}>
          {current?.img ? (
            <Art
              src={current.img}
              alt={`${current.album || current.title} — ${current.artist}`}
              fetchPriority="high"
              draggable={false}
            />
          ) : (
            <div className="station-art">
              <strong>
                <Wordmark text={station.mark} />
              </strong>
            </div>
          )}
          <HeartBloom type="songs" item={current} bloom={heart.bloom} onEnd={heart.onBloomEnd} />
        </div>
        {/* The song, across the whole width: its heart and menu are with
            the other things to do, in the row under it. */}
        <div className="now-meta">
          <div className="now-info" key={`info-${songKey}`}>
            <h2>{current?.title || station.label}</h2>
            {/* Artist, then the album after it on the same line, quieter. */}
            <p className="now-artist">
              <span>{current?.artist || station.tagline}</span>
              {current?.album &&
                current.album !== current.artist &&
                current.album !== current.title && (
                  <span className="now-album"> · {current.album}</span>
                )}
            </p>
          </div>
        </div>
        {/* One steady live region: screen readers hear each new song once,
            and only while it is playing. */}
        <p className="sr-only" aria-live="polite">
          {playing && current ? `Now playing: ${current.title} by ${current.artist}` : ""}
        </p>
        <div className="now-controls">
          {/* A labeled button, so it reads as "listen to the station", not a
              generic media control. The visible words lead its name. */}
          <button
            ref={playButton}
            className="primary-button hero-play"
            onClick={togglePlayback}
            data-busy={connecting || undefined}
          >
            <Icon name={playing || connecting ? "pause" : "play"} size={22} />
            <span className="hero-play-label">{text.button}</span>
            <span className="sr-only">, {station.label}</span>
          </button>
          {/* Then, in the order they're reached for: save the song, more
              for it, and where it plays. */}
          {current && (
            <div className="now-song-actions">
              <SaveSong track={current} className="hero-key" />
              <SongMenu track={current} stationLabel={station.label} className="hero-key" />
            </div>
          )}
          {CAST_KIND && (
            <button
              className="hero-key hero-cast"
              onClick={chooseAudioOutput}
              aria-label={CAST_NAME}
              title={CAST_NAME}
            >
              <Icon name={CAST_KIND || "cast"} size={22} />
            </button>
          )}
        </div>
        <div className="now-status" role="status">
          {statusLine(player, playlist)}
        </div>
        <div className="now-footer">
          <SleepTimer onAirNow={onAirNow} />
        </div>
      </div>
    </section>
  );
}

// In two columns the log scrolls independently, so all the available
// songs are within a swipe. A single column keeps the short preview.
const wide = window.matchMedia(
  "(min-width: 1001px), (min-width: 900px) and (orientation: landscape)",
);
const twoColumns = () => wide.matches;
function onLayoutChange(listener) {
  wide.addEventListener("change", listener);
  return () => wide.removeEventListener("change", listener);
}

function RecentlyPlayed({ playlist, station, split }) {
  const [expanded, setExpanded] = useState(false);
  const live = useLiveSong(playlist);
  const limit = split || expanded ? RECENT_MAX : RECENT_PREVIEW;
  // Everything but the song shown above; a stale latest report leads here.
  const earlier = live ? playlist.tracks.slice(1) : playlist.tracks;
  return (
    <section
      className="recent-panel"
      aria-labelledby="recent-heading"
      tabIndex={split ? 0 : undefined}
    >
      <div className="section-heading">
        <h2 id="recent-heading">Recently played</h2>
        <span className="subtle">{station.label}</span>
      </div>
      {playlist.status === "loading" && !earlier.length ? (
        <SkeletonList
          label="Loading the station playlist…"
          count={5}
          rowClass="track-row"
          artClass="skeleton-art"
        />
      ) : earlier.length ? (
        <>
          <div className="recent-rows">
            {earlier.slice(0, limit).map((t) => (
              <TrackRow
                key={`${t.date}-${t.time}-${t.title}`}
                track={t}
                showTime
                stationLabel={station.label}
              />
            ))}
          </div>
          <div className="playlist-more">
            {!split && earlier.length > RECENT_PREVIEW && (
              <MoreButton expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? "Show fewer songs" : "Show more songs"}
              </MoreButton>
            )}
            {/* Earlier days, and searching what played, live on the website. */}
            {(split || expanded || earlier.length <= RECENT_PREVIEW) && (
              <a className="text-button" href={PLAYLIST_URL} target="_blank" rel="noreferrer">
                Full playlist on xpn.org
              </a>
            )}
          </div>
        </>
      ) : (
        <div className="playlist-empty">
          <Icon name="music" size={25} />
          <p>The station has not reported any recent songs.</p>
          <a className="text-button" href={PLAYLIST_URL} target="_blank" rel="noreferrer">
            Open WXPN’s playlist
          </a>
        </div>
      )}
    </section>
  );
}

export function ListenScreen({ playlist, live, onWatch, onOpenShow }) {
  const { streamId, station } = usePlayer();
  const now = useNow();
  const split = useSyncExternalStore(onLayoutChange, twoColumns);
  // During the show's own live video the on-air band carries it instead.
  const merged = streamId === "xpn" && videoOfShow(live, onAirAt(new Date(now)));
  return (
    <>
      {station.songFeed && <PullToRefresh onRefresh={refreshPlaylist} />}
      <div className="live-workspace" data-split={split || undefined}>
        <div className="listen-stage">
          <div className="listen-heading">
            <h1>Listen live</h1>
            <Segmented
              label="Radio station"
              className="station-switcher"
              value={streamId}
              onChange={selectStream}
              options={STATION_OPTIONS}
            />
          </div>
          {!merged && <LiveCard live={live} onWatch={onWatch} />}
          <NowPlaying playlist={playlist} onOpenShow={onOpenShow} live={live} onWatch={onWatch} />
        </div>
        {/* Homegrown publishes no playlist, so it has no list to show. */}
        {station.songFeed && (
          <RecentlyPlayed key={streamId} playlist={playlist} station={station} split={split} />
        )}
      </div>
    </>
  );
}
