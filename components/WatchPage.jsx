import { useEffect, useId, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { flushSync } from "react-dom";
import { Art, Icon, MoreButton, useModal } from "../ui.jsx";
import { SaveButton } from "./SaveButton.jsx";
import { VideoCard } from "./VideoCard.jsx";
import { Toast } from "./Toast.jsx";
import { SHOWS } from "../catalog.js";
import { getFavorite } from "../favorites.js";
import { STATION_ART } from "../assets.js";
import { lengthLabel, mediumDay, stationWhen } from "../time.js";
import {
  fetchVideo,
  fillRow,
  framedPlayerUrl,
  playerUrl,
  rowOf,
  savedVideoItem,
  useVideos,
  videoRows,
} from "../videos.js";
import { youTubeEmbed } from "../updates.js";
import { youtubeId as youtubeIdFromRoute } from "../youtube-videos.js";
import { openPage } from "../links.js";
import {
  hasNativeYouTubePlayer,
  openNativeYouTubeVideo,
  youTubeVideoId,
  youTubeStartSeconds,
  youTubeVideoQueue,
  youTubeWatchUrl,
} from "../youtube-player.js";
import { useFeatures } from "../features.js";
import { useClockOnBlack } from "../hooks/useAppearance.js";
import { isOffline, useOffline } from "../hooks/useOffline.js";
import { useSheetDrag } from "../hooks/useSheetDrag.js";

// Watching a video, the way video apps do it: the picture full width at the
// top (pinned there on phones while the rest scrolls), then the title, who
// it's from, the description, and what to watch next. Wider, the next
// videos sit beside it. It covers the app until closed; Back closes it.
//
// A station video comes by Brightcove id (`videoId`); a live video (Free at
// Noon) comes as the station update itself (`live`).
//
// A station video plays in the app's own frame for Brightcove's player
// (public/video-player.html), which hides the title the player would draw
// over the picture. That frame is sandboxed away from the app; if the player
// can't start in it, the frame says so and Brightcove's own page takes over.
const FRAMED = "allow-scripts allow-presentation allow-popups";
const EMBEDDED = "allow-scripts allow-same-origin allow-presentation allow-popups";
// When the player itself can't run in the app's frame (its script won't
// load or start), the rest of the session goes straight to Brightcove's
// page rather than waiting on the frame for every video. A video that fails
// on its own falls back alone.
const FRAME_BROKEN = ["script", "player", "timeout"];
let frameFailed = false;

const UP_NEXT = 12;
// Under the video (phones, tablets), Up next starts with this many.
const UP_NEXT_FIRST = 3;

// "The Wiggles on World Cafe | Studio Session & Interview": the title, and
// what kind of video it is, shown on a line of its own.
const titleParts = (name = "") => {
  const [main, ...rest] = name.split(/\s*\|\s*/);
  return [main, rest.join(" · ")];
};

// Who a video is from: the show it is tagged with, else the station.
const showOf = (tags = []) => tags.map((t) => SHOWS[t]).find((s) => s?.name);

function Channel({ show }) {
  if (!show) {
    return (
      <div className="watch-channel">
        <Art src={STATION_ART} alt="" />
        <span>
          <strong>WXPN</strong>
          <small>88.5 FM Philadelphia</small>
        </span>
      </div>
    );
  }
  return (
    <div className="watch-channel">
      <Art src={show.img} alt="" />
      <span>
        <strong>{show.name}</strong>
        <small>{show.times?.[0] || show.host}</small>
      </span>
      <SaveButton type="shows" item={show} className="secondary-button watch-follow">
        {(saved) => (saved ? "Following" : "Follow")}
      </SaveButton>
    </div>
  );
}

// The description, three lines until opened, like a video app's: More is
// there only while some of it is cut off.
function About({ text, link }) {
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const measure = (p) => {
    if (!p) return;
    const observer = new ResizeObserver(() => {
      // Opened, it's whole, and Less stays to close it again.
      if (!p.parentElement.dataset.open) setCut(p.scrollHeight > p.clientHeight + 1);
    });
    observer.observe(p);
    return () => observer.disconnect();
  };
  if (!text && !link) return null;
  return (
    <div className="watch-about" data-open={open || undefined}>
      {text && (
        <p className="watch-description" ref={measure}>
          {text}
        </p>
      )}
      {link}
      {cut && (
        <button className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Less" : "More"}
        </button>
      )}
    </div>
  );
}

// What to watch next. Beside the video (wide screens) the list is there in
// full; under it, the first few lead and "Show more videos" opens the rest, so the
// description and the next video stay near the top.
function UpNext({ heading, videos, onPick }) {
  const id = useId();
  const list = useRef(null);
  const [all, setAll] = useState(false);
  // The button goes once used; focus moves on to the first video it showed.
  const seeMore = () => {
    flushSync(() => setAll(true));
    list.current?.querySelectorAll(".video-card")[UP_NEXT_FIRST]?.focus();
  };
  return (
    <section ref={list} className="watch-next" aria-labelledby={id} data-all={all || undefined}>
      <h3 id={id}>{heading}</h3>
      {videos.map((v) => (
        <VideoCard key={v.id} video={v} onWatch={onPick} />
      ))}
      {videos.length > UP_NEXT_FIRST && !all && (
        <MoreButton className="next-more" onClick={seeMore}>
          Show more videos
        </MoreButton>
      )}
    </section>
  );
}

// The Capacitor local origin cannot identify the iPhone app to YouTube.
// On iOS open the official player in a native WebView with the bundle ID as
// referrer. This leaves the Watch page, its next videos and Favorites intact.
function NativeYouTube({ id, start = 0, queue, poster, title }) {
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const playing = useRef(false);
  const session = useRef(null);
  useEffect(
    () => () => {
      session.current?.close?.();
    },
    [],
  );
  const play = async () => {
    if (playing.current) return;
    playing.current = true;
    setOpening(true);
    setFailed(false);
    try {
      if (hasNativeYouTubePlayer()) {
        session.current = openNativeYouTubeVideo(id, start, queue);
        await session.current;
      } else openPage(youTubeWatchUrl(id, start, queue));
    } catch {
      setFailed(true);
    } finally {
      session.current = null;
      playing.current = false;
      setOpening(false);
    }
  };
  return (
    <div className="watch-youtube-preview">
      {poster && <Art src={poster} alt="" />}
      <button
        className="watch-youtube-play"
        disabled={opening}
        onClick={play}
        aria-label={`Play ${title || "video"} on YouTube`}
      >
        <Icon name="play" size={28} />
        <span>{opening ? "Opening…" : "Play video"}</span>
      </button>
      {failed && <p role="status">Couldn’t open the player. Use Open in YouTube below.</p>}
    </div>
  );
}

export function WatchPage({ videoId, live, onPick, onClose }) {
  const ref = useRef(null);
  const player = useRef(null);
  useClockOnBlack(player);
  useEffect(() => {
    const el = player.current,
      sheet = ref.current;
    const size = () => sheet.style.setProperty("--watch-pinned-h", `${el.offsetHeight}px`);
    size();
    const resize = new ResizeObserver(size);
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  const drag = useSheetDrag();
  const titleId = useId();
  const rows = videoRows(useVideos().sections);
  const videosOn = useFeatures().videos;
  const listed = videoId && rows.flatMap((r) => r.videos).find((v) => v.id === videoId);

  // Opened from Favorites, a video can be older than any list: what was saved
  // of it plays at once.
  const [saved] = useState(() => videoId && getFavorite("videos", { id: videoId }));

  // Opened with no connection, the page says so and starts the video once it
  // is back, rather than framing the browser's own error page. A video that
  // has begun loading stays: its player goes on with what it holds.
  const offline = useOffline();
  const opened = videoId || "live";
  const [begun, setBegun] = useState(null);
  const waiting = begun !== opened;
  if (waiting && !offline) setBegun(opened);

  // Not in the lists (that one, or a link's): ask Brightcove for it.
  const [fetched, setFetched] = useState(null);
  useEffect(() => {
    if (!videoId || waiting || listed || fetched?.id === videoId) return;
    const controller = new AbortController();
    fetchVideo(videoId, controller.signal).then(
      (video) => setFetched({ id: videoId, video }),
      () => controller.signal.aborted || setFetched({ id: videoId, failed: true }),
    );
    return () => controller.abort();
  }, [videoId, waiting, listed, fetched?.id]);
  const video =
    listed ||
    (fetched?.id === videoId && fetched.video) ||
    (saved?.id === videoId && saved) ||
    null;
  const failed = Boolean(videoId && fetched?.id === videoId && fetched.failed);

  // The frame can ask for Brightcove's own player page instead.
  const frame = useRef(null);
  // The video falling back on its own, or "all" once the frame is broken.
  const [unframed, setUnframed] = useState(frameFailed ? "all" : null);
  useEffect(() => {
    const onMessage = (e) => {
      if (e.source && e.source === frame.current?.contentWindow) {
        if (e.data?.type !== "wxpn:video-fallback") return;
        // The connection went, not the frame: wait for it.
        if (isOffline()) return setBegun(null);
        if (FRAME_BROKEN.includes(e.data.why)) frameFailed = true;
        setUnframed(frameFailed ? "all" : videoId);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [videoId]);

  // A full-screen dialog: focus stays inside, Escape and Back close it.
  useModal(ref, ".watch-title");
  // A new video starts at the top.
  useEffect(() => {
    ref.current?.scrollTo?.({ top: 0 });
  }, [videoId]);

  // Up next is the rest of the video's row; with a live video, the first row.
  // With videos switched off by the station, a live video stands alone.
  const row = (video ? rows.find((r) => r.label === rowOf(video)) : rows[0]) || {
    label: video ? rowOf(video) : "",
    videos: [],
  };
  useEffect(() => {
    if (videosOn && row.label) fillRow(row.label, UP_NEXT + 1);
  }, [videosOn, row.label]);
  const next = videosOn ? row.videos.filter((v) => v.id !== videoId).slice(0, UP_NEXT) : [];
  const youtubeRouteId = youtubeIdFromRoute(videoId);
  const youtubeId = (video && youtubeRouteId) || youTubeVideoId(live?.watch);
  const youtubeStart = live ? youTubeStartSeconds(live.watch) : 0;
  const queue = live ? youTubeVideoQueue(live.watch) : {};
  const fallbackId = youtubeRouteId || youtubeId;
  const youtubeWatch = fallbackId ? youTubeWatchUrl(fallbackId, youtubeStart, queue) : live?.watch;
  const nativeYouTube = Boolean(youtubeId) && Capacitor.getPlatform() === "ios";
  const isYouTube = Boolean(youtubeRouteId || live);
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  const framed = Boolean(video) && !isYouTube && unframed !== "all" && unframed !== video.id;
  let src = null;
  if (!waiting && !hidden && youtubeId && !nativeYouTube)
    src = youTubeEmbed(youtubeWatch)?.replace("autoplay=1", "autoplay=0");
  else if (!waiting && video && !isYouTube)
    src = framed ? framedPlayerUrl(video.id) : playerUrl(video.id);
  else if (!waiting && !hidden && live && !nativeYouTube)
    src = youTubeEmbed(live.watch)?.replace("autoplay=1", "autoplay=0");
  const [title, kind] = video ? titleParts(video.name) : [live?.title || "", ""];
  const meta = video
    ? [mediumDay(video.published), lengthLabel(video.duration)].filter(Boolean).join(" · ")
    : live
      ? live.state === "live"
        ? "Live now"
        : stationWhen(live.starts)
      : "";
  const show = video ? showOf(video.tags) : SHOWS[live?.show];

  return (
    <dialog
      ref={(el) => {
        ref.current = el;
        return drag(el);
      }}
      className="watch-page"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="watch-layout">
        <div className="watch-main">
          <div className="watch-player" ref={player}>
            <div className="watch-bar">
              <button
                className="icon-button watch-close"
                onClick={onClose}
                aria-label="Close video"
              >
                <span className="watch-close-phone">
                  <Icon name="chevD" size={26} />
                </span>
                <span className="watch-close-wide">
                  <Icon name="back" size={20} />
                </span>
              </button>
              {video && <span>{row.label}</span>}
            </div>
            <div className="watch-frame" data-youtube={isYouTube || undefined}>
              {nativeYouTube && !waiting ? (
                <NativeYouTube
                  key={youtubeWatch}
                  id={youtubeId}
                  start={youtubeStart}
                  queue={queue}
                  poster={video?.poster || live?.image}
                  title={title}
                />
              ) : src ? (
                <iframe
                  key={src}
                  ref={frame}
                  src={src}
                  title={kind ? `${title} · ${kind}` : title}
                  allow="autoplay *; encrypted-media *; picture-in-picture *; fullscreen *"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  sandbox={framed ? FRAMED : EMBEDDED}
                />
              ) : (
                <div className="watch-status" role="status">
                  {waiting
                    ? "You’re offline. The video starts when you reconnect."
                    : failed
                      ? "This video can’t be played right now."
                      : "Loading…"}
                  {failed && !waiting && (
                    <button className="text-button" onClick={() => setFetched(null)}>
                      Try again
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="watch-info">
            {/* The heart beside the title saves the video, as it saves a
                song beside its title on Listen. */}
            <div className="watch-head">
              <h2 id={titleId} className="watch-title" tabIndex={-1}>
                {title || <span className="sr-only">Video</span>}
                {(kind || meta) && (
                  <span className="watch-kind">
                    <span className="sr-only"> · </span>
                    {[kind, meta].filter(Boolean).join(" · ")}
                  </span>
                )}
              </h2>
              {video && (
                <SaveButton
                  type="videos"
                  item={savedVideoItem(video)}
                  name={title}
                  className="icon-button watch-save"
                />
              )}
            </div>
            <Channel show={show} />
            <About
              key={videoId || "live"}
              text={video ? video.description : live?.text}
              link={
                youtubeWatch && (
                  <a className="text-button" href={youtubeWatch} target="_blank" rel="noreferrer">
                    Open in YouTube
                  </a>
                )
              }
            />
          </div>
        </div>
        {next.length > 0 && (
          <UpNext
            key={videoId || "live"}
            heading={video ? "Up next" : "More videos"}
            videos={next}
            onPick={onPick}
          />
        )}
      </div>
      <Toast inModal />
    </dialog>
  );
}
