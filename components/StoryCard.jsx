import { Art, Icon } from "../ui.jsx";
import { MenuHead, MenuItem, MenuSave, shareFrom } from "./MenuItems.jsx";
import { useFeatures } from "../features.js";
import { holdable, openHoldMenu } from "../hold.js";
import { useNow } from "../hooks/useNow.js";
import { openScreen, openStory } from "../hooks/useRoute.js";
import { opening, storyDay, useStories } from "../stories.js";

// A story in a list, set as a newspaper sets one: the headline, and a small
// square photo at its right. The newest one leads (`lead`), with its photo
// large and a line on what it is about.
export function StoryCard({ story, lead = false }) {
  const { title } = story;
  const photo = lead ? story.photo : story.thumb;
  // Press and hold: read it, save it, share it.
  const hold = holdable(() =>
    openHoldMenu({
      label: title,
      render: (close) => (
        <>
          <MenuHead art={story.thumb} title={title} line={<StoryLine story={story} />} />
          <MenuItem
            icon="navStories"
            onClick={() => {
              close();
              openStory(story.id);
            }}
          >
            Read
          </MenuItem>
          <MenuSave type="stories" item={story} name={title} close={close} />
          <MenuItem icon="shareAlt" onClick={shareFrom(close, title, title, story.url)}>
            Share story
          </MenuItem>
        </>
      ),
    }),
  );
  return (
    <button
      ref={hold}
      className={`story-card ${lead ? "story-first" : ""}`}
      onClick={() => openStory(story.id)}
    >
      <span className="story-card-words">
        <strong>{title}</strong>
        {lead && <span className="story-summary">{story.summary || opening(story.words)}</span>}
        <small className="story-line">
          <StoryLine story={story} />
        </small>
      </span>
      {photo && <Art src={photo} loading={lead ? "eager" : "lazy"} />}
    </button>
  );
}

// The series it is in, if any, and the day it came out.
export function StoryLine({ story }) {
  const day = storyDay(story.published, useNow());
  return (
    <>
      {story.topic && <b>{story.topic}</b>} {day}
    </>
  );
}

// Placeholders while stories load, set as what they stand in for: the one
// that leads (`lead`), then rows.
export function SkeletonStories({ label, lead }) {
  const card = (kind, i) => (
    <span className={`story-card ${kind}`} aria-hidden="true" key={i}>
      <SkeletonWords />
      <span className="skeleton-block" />
    </span>
  );
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      {lead && card("story-first")}
      <div className="story-list">{[0, 1, 2, 3, 4, 5].map((i) => card("", i))}</div>
    </div>
  );
}
export const SkeletonWords = () => (
  <span className="story-skeleton" aria-hidden="true">
    <span className="skeleton-block" />
    <span className="skeleton-block" />
    <span className="skeleton-block" />
  </span>
);

// On Listen, under what played: the three newest, and the way to the rest.
export function NewestStories() {
  const { stories } = useStories();
  if (!useFeatures().stories || !stories.length) return null;
  return (
    <section className="recent-panel stories-panel" aria-labelledby="stories-heading">
      <div className="section-heading">
        <h2 id="stories-heading">Stories</h2>
      </div>
      <div className="story-list">
        {stories.slice(0, 3).map((story) => (
          <StoryCard key={story.id} story={story} />
        ))}
      </div>
      <div className="playlist-more">
        <button className="text-button" onClick={() => openScreen("stories")}>
          More stories
          <Icon name="chev" size={15} />
        </button>
      </div>
    </section>
  );
}
