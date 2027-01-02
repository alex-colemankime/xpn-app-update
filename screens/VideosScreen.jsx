import { useEffect, useRef, useState } from "react";
import { counted } from "../text.js";
import { Empty, NoMatches, SearchField } from "../ui.jsx";
import {
  fillRow,
  loadEveryVideo,
  loadVideos,
  matchVideos,
  oneFeed,
  useVideos,
  groupVideoRows,
} from "../videos.js";
import { DiscoverHeading } from "../components/Navigation.jsx";
import { Shelf } from "../components/Shelf.jsx";
import { SkeletonCard, VideoCard } from "../components/VideoCard.jsx";
import { PullToRefresh } from "../components/PullToRefresh.jsx";
import { useNearScreen } from "../hooks/useNearScreen.js";

const plain = { date: false, within: "World Cafe" };
const retry = () => loadVideos({ force: true });

// Discover › Watch: the station's collections (config.js) as one, the newest
// video large, then every other one in the row of its section. A search has
// the rest of the lists read, to look through them all. No dates here: the
// order says which are new. And no "World Cafe": its name is on its posters.
export function VideosScreen({ onWatch }) {
  const state = useVideos();
  const [query, setQuery] = useState("");
  const { videos, status, more, moreFailed } = oneFeed(state.sections);
  const found = matchVideos(videos, query);
  const [newest] = videos;
  const searching = Boolean(query.trim());
  // Every page, for a search, only while it is still being searched (a
  // "Try again" too): cleared or left, the rest isn't downloaded.
  const wanted = useRef(false);
  const loadForSearch = () => loadEveryVideo(() => wanted.current);
  useEffect(() => {
    if (!searching) return;
    wanted.current = true;
    loadForSearch();
    return () => {
      wanted.current = false;
    };
  }, [searching]);

  let content;
  if (!videos.length && status === "error") {
    content = (
      <Empty icon="video" title="Videos are unavailable" action="Try again" onAction={retry}>
        Please try again in a few minutes.
      </Empty>
    );
  } else if (!videos.length && status === "live") {
    content = (
      <Empty icon="video" title="No videos here yet">
        New sessions appear here as they are posted.
      </Empty>
    );
  } else if (!searching) {
    content = (
      <>
        {status === "cache" && state.loadedAt > 0 && (
          <p className="data-note">
            Some videos couldn’t be loaded, so these may not be all of them.{" "}
            <button className="text-button" onClick={retry}>
              Try again
            </button>
          </p>
        )}
        {newest ? (
          <VideoCard video={newest} onWatch={onWatch} hero {...plain} />
        ) : (
          <SkeletonCard kind="video-hero" label="Loading videos…" />
        )}
        {groupVideoRows(videos).map((row) => (
          <VideoRow
            key={row.label}
            label={row.label}
            videos={row.videos.filter((v) => v !== newest)}
            more={row.label.endsWith(" on YouTube") ? false : more}
            failed={moreFailed}
            onWatch={onWatch}
          />
        ))}
      </>
    );
  } else if (!found.length && more && !moreFailed) {
    content = (
      <div className="video-grid">
        <SkeletonCard label="Searching…" />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  } else if (!found.length && more) {
    content = (
      <Empty
        icon="search"
        title="Couldn’t search all videos"
        action="Try again"
        onAction={loadForSearch}
      >
        No match in the {counted(videos.length, "most recent videos")}. The rest didn’t load.
      </Empty>
    );
  } else if (!found.length) {
    content = (
      <NoMatches title="No matching videos" onClear={() => setQuery("")}>
        Try an artist, a song or a session.
      </NoMatches>
    );
  } else {
    content = (
      <>
        <div className="video-grid">
          {found.map((video) => (
            <VideoCard key={video.id} video={video} onWatch={onWatch} {...plain} />
          ))}
        </div>
        {more && !moreFailed && (
          <p className="data-note">Searching the {counted(videos.length, "most recent videos")}.</p>
        )}
        {more && moreFailed && (
          <p className="data-note">
            Couldn’t search all videos, so there may be more.{" "}
            <button className="text-button" onClick={loadForSearch}>
              Try again
            </button>
          </p>
        )}
      </>
    );
  }

  return (
    <>
      <PullToRefresh onRefresh={retry} />
      <div className="toolbar">
        <DiscoverHeading screen="videos" />
        <SearchField value={query} onChange={setQuery} placeholder="Search videos" />
      </div>
      <div className="videos">{content}</div>
    </>
  );
}

// As many cards as the window is wide, and two to slide to.
const FEW = Math.ceil(innerWidth / 280) + 2;

// One section's videos. They lie anywhere in the station's long list, so the
// row reads on in it once it is near the screen, and again as its end is.
function VideoRow({ label, videos, more, failed, onWatch }) {
  const [ref, near] = useNearScreen();
  const [count, setCount] = useState(FEW);
  useEffect(() => {
    if (near) fillRow(label, count);
  }, [near, label, count]);
  const shown = videos.slice(0, count);
  const short = more && videos.length < count;
  if (!videos.length && !more) return null;
  return (
    <Shelf
      ref={ref}
      title={label}
      onEnd={() => setCount(shown.length + FEW)}
      onRetry={short && failed ? () => fillRow(label, count) : undefined}
      waiting={short ? count - videos.length : 0}
    >
      {shown.map((video) => (
        <VideoCard key={video.id} video={video} onWatch={onWatch} {...plain} />
      ))}
    </Shelf>
  );
}
