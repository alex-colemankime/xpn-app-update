import { useState, useSyncExternalStore } from "react";
import { Empty, MoreButton, NoMatches, SearchField } from "../ui.jsx";
import { DiscoverHeading } from "../components/Navigation.jsx";
import { PullToRefresh } from "../components/PullToRefresh.jsx";
import { Shelf } from "../components/Shelf.jsx";
import { StoryCard } from "../components/StoryCard.jsx";
import { SkeletonCard } from "../components/VideoCard.jsx";
import { useEveryShow } from "../hooks/useEveryShow.js";
import { loadStoryRows, STORY_ROWS, useStories, useStorySearch } from "../stories.js";

const refresh = () => loadStoryRows({ force: true });

// Discover › Read: the newest story on xpn.org leading, then a row for each
// filter of its own page. Search asks xpn.org, so it reaches back through all
// of them.
export function StoriesScreen() {
  const [query, setQuery] = useState("");
  const { stories, status } = useStories();
  useEveryShow(loadStoryRows, []);
  const search = useStorySearch(query.trim());
  const [lead] = stories;

  let content;
  if (search) {
    content = <Found search={search} onClear={() => setQuery("")} />;
  } else if (lead || status === "loading") {
    content = (
      <>
        {status === "error" && (
          <p className="data-note">
            The newest stories couldn’t be loaded.{" "}
            <button className="text-button" onClick={refresh}>
              Try again
            </button>
          </p>
        )}
        {lead ? (
          <StoryCard story={lead} lead />
        ) : (
          <SkeletonCard kind="video-hero" label="Loading stories…" />
        )}
        {STORY_ROWS.map((row) => (
          <StoryRow key={row.title} {...row} lead={lead} />
        ))}
      </>
    );
  } else if (status === "error") {
    content = (
      <Empty
        icon="navStories"
        title="Stories are unavailable"
        action="Try again"
        onAction={refresh}
      >
        Please try again in a few minutes.
      </Empty>
    );
  } else {
    content = (
      <Empty icon="navStories" title="No stories here yet">
        New stories appear here as xpn.org publishes them.
      </Empty>
    );
  }

  return (
    <>
      <PullToRefresh onRefresh={refresh} />
      <div className="toolbar">
        <DiscoverHeading screen="stories" />
        <SearchField value={query} onChange={setQuery} placeholder="Search stories" />
      </div>
      <div className="videos">{content}</div>
    </>
  );
}

// One filter's stories, reading on as its end comes near. The one that leads
// the page isn't in it again.
function StoryRow({ title, list, lead }) {
  const { stories, status, next, moreFailed } = useSyncExternalStore(
    list.subscribe,
    list.getSnapshot,
  );
  const shown = stories.filter((s) => s.id !== lead?.id);
  if (!shown.length && status === "live") return null;
  const failed = shown.length ? moreFailed : status === "error";
  return (
    <Shelf
      title={title}
      onEnd={next && !failed ? list.more : undefined}
      onRetry={failed ? (shown.length ? list.more : list.load) : undefined}
      waiting={shown.length ? Number(Boolean(next)) : 5}
    >
      {shown.map((story) => (
        <StoryCard key={story.id} story={story} />
      ))}
    </Shelf>
  );
}

// What a search found, as a list.
function Found({ search: { list, state }, onClear }) {
  const { stories, status, next, adding, moreFailed } = state;
  if (stories.length) {
    return (
      <>
        <div className="video-grid">
          {stories.map((story) => (
            <StoryCard key={story.id} story={story} />
          ))}
        </div>
        {moreFailed && (
          <p className="data-note" role="status">
            Couldn’t load more stories. Please try again in a few minutes.
          </p>
        )}
        {next && (
          <MoreButton onClick={list.more}>
            {moreFailed ? "Try again" : adding ? "Loading…" : "Show more stories"}
          </MoreButton>
        )}
      </>
    );
  }
  if (status === "loading") {
    return (
      <div className="video-grid">
        <SkeletonCard kind="story-card" label="Searching…" />
        <SkeletonCard kind="story-card" />
        <SkeletonCard kind="story-card" />
      </div>
    );
  }
  if (status === "error") {
    return (
      <Empty
        icon="navStories"
        title="Search is unavailable"
        action="Try again"
        onAction={list.load}
      >
        Please try again in a few minutes.
      </Empty>
    );
  }
  return (
    <NoMatches title="No matching stories" onClear={onClear}>
      Try an artist, a venue or a show.
    </NoMatches>
  );
}
