import { useEffect, useRef, useState } from "react";
import { stageVars, useHeldTint } from "../art-tint.js";
import { reduced } from "../motion.js";
import { selectStream, togglePlayback, VOLUME_SETTABLE } from "../player.js";
import { STATION_OPTIONS } from "../streams.js";
import { refreshPlaylist, titleText, useLiveSong } from "../nowplaying.js";
import { onAirAt } from "../catalog.js";
import { playbackText, songInfoLine, statusLine } from "../playback-text.js";
import { Icon, Art, MoreButton, Wordmark, Segmented, SkeletonList, heightVar } from "../ui.jsx";
import { HeartBloom, heartSong, SaveSong } from "../components/SaveButton.jsx";
import { SongMenu, TrackRow } from "../components/TrackRow.jsx";
import { OnAir, videoOfShow } from "../components/OnAir.jsx";
import { PlayerVolume } from "../components/PlayerBar.jsx";
import { RecordKey } from "../components/RecordKey.jsx";
import { SleepTimer } from "../components/SleepTimer.jsx";
import { LiveCard } from "../components/StationUpdates.jsx";
import { CAST_KIND, CAST_NAME } from "../cast.js";
import { openOutput } from "../player-sheets.js";
import { usePlayer } from "../hooks/usePlayer.js";
import { useHeroVisibility } from "../hooks/useHeroVisibility.js";
import { useNow } from "../hooks/useNow.js";
import { useDoubleTap } from "../hooks/useDoubleTap.js";
import { PLAYLIST_URL } from "../links.js";
import { localClock } from "../time.js";
import { OverflowLine } from "../components/OverflowLine.jsx";
import { PullToRefresh } from "../components/PullToRefresh.jsx";
import { NewestStories } from "../components/StoryCard.jsx";

const RECENT_PREVIEW = 6;
const RECENT_MAX = 50;

// How tall the song's name and artist are, so that on phones the artwork
// leaves them room (styles/responsive.css, .now-card).
const songText = heightVar("--song-h");
// A long name is set a size smaller, and the longest two (styles/listen.css,
// .now-info h2), so none is cut short.
const sizeFor = (title) => (title.length > 46 ? "s" : title.length > 32 ? "m" : undefined);

// A double tap on the artwork hearts the song, and a heart blooms over it
// in the song's own heart color (SaveButton.jsx, HeartBloom).
function useDoubleTapHeart(song) {
  const [bloom, setBloom] = useState(0);
  const onPointerUp = useDoubleTap(() => {
    if (song && heartSong(song)) setBloom((n) => n + 1);
  });
  return { bloom, onPointerUp, onBloomEnd: () => setBloom(0) };
}

// On the heading's line on wider screens; on phones right over the artwork they
// change, in its color. Styles show one of the two.
function Stations({ variant }) {
  const { streamId } = usePlayer();
  return (
    <Segmented
      label="Radio station"
      variant={variant}
      value={streamId}
      onChange={selectStream}
      options={STATION_OPTIONS}
    />
  );
}

function NowPlaying({ playlist, onOpenShow, live, onWatch }) {
  const player = usePlayer();
  const { station, streamId, playing, connecting, casting } = player;
  const now = useNow();
  // Only a fresh report is presented as playing; an old one waits in
  // Recently played.
  const current = useLiveSong(playlist);
  const text = playbackText(player);
  const heart = useDoubleTapHeart(current);
  const controls = useRef(null);
  useHeroVisibility(controls);
  const trouble = useRef(null);
  useTroubleInView(trouble, player.status);
  // The FM schedule only describes WXPN; XPN2 and Homegrown have none.
  const onAirNow = streamId === "xpn" ? onAirAt(new Date(now)) : null;
  // Keyed on the song, so a new song fades in rather than snapping.
  const songKey = current ? `${current.date}-${current.time}-${current.title}` : streamId;

  return (
    <section className="now-card" aria-label="Current song" data-playing={playing || undefined}>
      <OnAir
        station={station}
        onAirNow={onAirNow}
        onOpenShow={onOpenShow}
        live={live}
        onWatch={onWatch}
      />
      <div className="now-stage">
        <span className="dust" aria-hidden="true" />
        <Stations variant="words" />
        <div className="now-art" key={`art-${songKey}`} onPointerUp={heart.onPointerUp}>
          {current?.img ? (
            <Art
              src={current.img}
              alt={`${current.album || current.title} — ${current.artist}`}
              fetchPriority="high"
              draggable={false}
            />
          ) : (
            <div className="station-art" style={{ "--letters": station.mark.length }}>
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
          <div className="now-info" key={`info-${songKey}`} ref={songText}>
            <h2 data-size={sizeFor(current?.title || "")}>
              {titleText(current?.title || station.label)}
            </h2>
            {/* Artist, then the album after it, quieter. With no song, what the
                station is, unless the row over the stage says so. */}
            <OverflowLine as="p" className="now-artist">
              <span>{current?.artist || (onAirNow && station.tagline)}</span>
              {current?.album &&
                current.album !== current.artist &&
                current.album !== current.title && (
                  <span className="now-album">
                    {"\u00a0· "}
                    {current.album}
                  </span>
                )}
            </OverflowLine>
            {/* Over the keys, where it shows; the artwork leaves it room. */}
            <p className="now-note" role="status">
              {songInfoLine(player, playlist)}
            </p>
          </div>
        </div>
        {/* One steady live region: screen readers hear each new song once,
            and only while it is playing. */}
        <p className="sr-only" aria-live="polite">
          {playing && current ? `Now playing: ${current.title} by ${current.artist}` : ""}
        </p>
        <div className="now-controls" ref={controls}>
          {/* A labeled button, so it reads as "listen to the station", not a
              generic media control. The visible words lead its name. */}
          <RecordKey
            className="hero-play"
            playing={playing}
            busy={connecting}
            onClick={togglePlayback}
          >
            <span className="record-words">{text.button}</span>
            <span className="sr-only">, {text.hint || station.label}</span>
          </RecordKey>
          {/* Then, in the order they're reached for: save the song, more
              for it, and where it plays. */}
          <div className="hero-keys">
            {current && (
              <>
                <SaveSong track={current} className="hero-key" />
                <SongMenu track={current} stationLabel={station.label} className="hero-key" />
              </>
            )}
            {CAST_KIND && (
              <button
                className="hero-key"
                onClick={() => openOutput()}
                aria-label={CAST_NAME}
                title={CAST_NAME}
              >
                <Icon name="output" size={24} />
              </button>
            )}
          </div>
        </div>
        <div className="now-status" role="status" ref={trouble}>
          {statusLine(player)}
        </div>
        <div className="now-under" aria-hidden="true" />
        <div className="now-footer">
          <SleepTimer onAirNow={onAirNow} />
          {/* The bar, which has it on a wide window, is aside here. */}
          {VOLUME_SETTABLE && !casting && <PlayerVolume />}
        </div>
      </div>
    </section>
  );
}

// Under the keys, the reason the stream stopped is behind the tab bar on most
// phones. With the keys on screen (useHeroVisibility), the page moves up just
// enough to show it.
function useTroubleInView(line, status) {
  useEffect(() => {
    if (!["reconnecting", "error", "blocked"].includes(status)) return;
    if (!("heroVisible" in document.documentElement.dataset)) return;
    line.current.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
  }, [line, status]);
}

// Beside the song (two columns, wide screens), the list runs down as far as
// the window does, or as Listen live if that is lower, so there's no gap
// under it: as many songs as fit, never fewer than the phone's preview.
// Measured once the songs are in, and again as the song's column or the
// window changes size.
function useRowsThatFit(panel, ready) {
  const [fit, setFit] = useState(RECENT_PREVIEW);
  useEffect(() => {
    const list = panel.current;
    const rows = ready && list.querySelector(".recent-rows");
    if (!rows || typeof ResizeObserver === "undefined") return;
    const card = list.closest(".live-workspace").querySelector(".now-card");
    const wide = window.matchMedia("(min-width: 1001px)");
    const measure = () => {
      if (!wide.matches) return setFit(RECENT_PREVIEW);
      const { top, height } = list.getBoundingClientRect();
      // The window, less the page's own space at its end.
      const clear = parseFloat(getComputedStyle(list.closest(".page-content")).paddingBottom);
      const toWindow = window.innerHeight - clear - (top + window.scrollY);
      const room = Math.max(card.getBoundingClientRect().height, toWindow);
      const forRows = room - (height - rows.offsetHeight);
      const each = rows.offsetHeight / rows.childElementCount;
      setFit(Math.max(RECENT_PREVIEW, Math.floor(forRows / each)));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [panel, ready]);
  return fit;
}

// Keyed by station in the parent, so switching stations collapses the list.
function RecentlyPlayed({ playlist, station }) {
  const [expanded, setExpanded] = useState(false);
  const live = useLiveSong(playlist);
  const panel = useRef(null);
  const failed = playlist.status === "unavailable";
  // Everything but the song shown above; a stale latest report leads here.
  const earlier = live ? playlist.tracks.slice(1) : playlist.tracks;
  // Never more than the longer list holds, so "Show more songs" always
  // shows more (a very tall window fits more rows than that).
  const preview = Math.min(useRowsThatFit(panel, earlier.length > 0), RECENT_MAX);
  const more = Math.min(earlier.length, RECENT_MAX) > preview;
  return (
    <section className="recent-panel" aria-labelledby="recent-heading" ref={panel}>
      <div className="section-heading">
        <h2 id="recent-heading" tabIndex={-1}>
          Recently played
        </h2>
        <span className="subtle">{station.label}</span>
      </div>
      {failed && playlist.since && earlier.length > 0 && (
        <p className="data-note">Last updated {localClock(playlist.since)}.</p>
      )}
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
            {earlier.slice(0, expanded ? RECENT_MAX : preview).map((t) => (
              <TrackRow
                key={`${t.date}-${t.time}-${t.title}`}
                track={t}
                showTime
                stationLabel={station.label}
              />
            ))}
          </div>
          <div className="playlist-more">
            {more && (
              <MoreButton
                expanded={expanded}
                onClick={(event) => {
                  const button = event.currentTarget;
                  setExpanded(!expanded);
                  if (expanded)
                    requestAnimationFrame(() => button.scrollIntoView({ block: "nearest" }));
                }}
              >
                {expanded ? "Show fewer songs" : "Show more songs"}
              </MoreButton>
            )}
            {/* Earlier days, and searching what played, live on the website. */}
            {(expanded || !more) && (
              <a className="text-button" href={PLAYLIST_URL} target="_blank" rel="noreferrer">
                {station.id === "xpn" ? "Full playlist on xpn.org" : "Playlists on xpn.org"}
              </a>
            )}
          </div>
        </>
      ) : (
        <div className="playlist-empty">
          <Icon name="music" size={25} />
          <p>{failed ? "Couldn’t load recently played." : "No songs reported yet."}</p>
          {failed && (
            <button className="text-button" onClick={() => refreshPlaylist()}>
              Try again
            </button>
          )}
          <a className="text-button" href={PLAYLIST_URL} target="_blank" rel="noreferrer">
            Playlists on xpn.org
          </a>
        </div>
      )}
    </section>
  );
}

export function ListenScreen({ playlist, live, onWatch, onOpenShow }) {
  const { streamId, station } = usePlayer();
  const now = useNow();
  // During the show's own live video its on-air row carries it instead.
  const merged = streamId === "xpn" && videoOfShow(live, onAirAt(new Date(now)));
  // The song's own color, behind its artwork, name and keys, and on phones in
  // the layers above them.
  const tint = useHeldTint(useLiveSong(playlist)?.img);
  return (
    <div
      className="listen"
      data-tinted={tint ? "" : undefined}
      style={tint ? stageVars(tint) : undefined}
    >
      {station.songFeed && <PullToRefresh onRefresh={refreshPlaylist} />}
      <div className="listen-heading">
        <h1>Listen live</h1>
        <Stations />
      </div>
      {!merged && <LiveCard live={live} onWatch={onWatch} />}
      <div className="live-workspace">
        <NowPlaying playlist={playlist} onOpenShow={onOpenShow} live={live} onWatch={onWatch} />
        <div className="live-lists">
          {/* Homegrown publishes no playlist, so it has no list to show. */}
          {station.songFeed && (
            <RecentlyPlayed key={streamId} playlist={playlist} station={station} />
          )}
        </div>
      </div>
      <NewestStories />
    </div>
  );
}
