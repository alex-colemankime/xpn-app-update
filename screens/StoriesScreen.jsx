import { useState } from "react";
import { Empty, MoreButton, NoMatches, SearchField } from "../ui.jsx";
import { DiscoverHeading } from "../components/Navigation.jsx";
import { PullToRefresh } from "../components/PullToRefresh.jsx";
import { StoryCard } from "../components/StoryCard.jsx";
import { SkeletonCards } from "../components/VideoCard.jsx";
import { loadMoreStories, loadStories, useStories, useStorySearch } from "../stories.js";

const refresh = () => loadStories({ force: true });

// Discover › Read: what xpn.org has published, newest first, the newest one
// leading. Search asks xpn.org, so it reaches back through all of them.
export function StoriesScreen() {
  const [query, setQuery] = useState("");
  const newest = useStories();
  const search = useStorySearch(query.trim());
  const { stories, status, next, adding, moreFailed } = search?.state || newest;
  const retry = search ? search.list.load : refresh;
  const more = search ? search.list.more : loadMoreStories;

  let content;
  if (stories.length) {
    const [first, ...rest] = stories;
    content = (
      <>
        {status === "error" && (
          <p className="data-note">
            The newest stories couldn’t be loaded.{" "}
            <button className="text-button" onClick={retry}>
              Try again
            </button>
          </p>
        )}
        {!search && <StoryCard story={first} lead />}
        <div className="video-grid">
          {(search ? stories : rest).map((story) => (
            <StoryCard key={story.id} story={story} />
          ))}
        </div>
        {moreFailed && (
          <p className="data-note" role="status">
            Couldn’t load more stories. Please try again in a few minutes.
          </p>
        )}
        {next && (
          <MoreButton onClick={more}>
            {moreFailed ? "Try again" : adding ? "Loading…" : "Show more stories"}
          </MoreButton>
        )}
      </>
    );
  } else if (status === "loading") {
    content = (
      <SkeletonCards
        label={search ? "Searching…" : "Loading stories…"}
        lead={!search}
        kind="story-card"
      />
    );
  } else if (status === "error") {
    content = (
      <Empty
        icon="navStories"
        title={search ? "Search is unavailable" : "Stories are unavailable"}
        action="Try again"
        onAction={retry}
      >
        Please try again in a few minutes.
      </Empty>
    );
  } else if (search) {
    content = (
      <NoMatches title="No matching stories" onClear={() => setQuery("")}>
        Try an artist, a venue or a show.
      </NoMatches>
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
