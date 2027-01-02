import { useEffect, useId, useRef, useState } from "react";
import { Empty, Icon, share, useModal } from "../ui.jsx";
import { Hear, StoryBody, StoryLink } from "./StoryBody.jsx";
import { SaveButton } from "./SaveButton.jsx";
import { FootBlur } from "./StatusScrim.jsx";
import { StoryCard, StoryLine } from "./StoryCard.jsx";
import { Toast } from "./Toast.jsx";
import { track } from "../analytics.js";
import { useArchive } from "../archive.js";
import { SHOWS } from "../catalog.js";
import { useFeatures } from "../features.js";
import { sheetControls, useSheetDrag } from "../hooks/useSheetDrag.js";
import { episodeFor, hostNamed, nprPlayer, useStories, useStory } from "../stories.js";

const MORE = 3;

// A story, open: it slides up over the app while the radio plays on, its bar
// (`player`, App.jsx) at the foot, so nothing has to stop to read. Close,
// Escape, Back and a pull down put it away, and the screen under it is as it
// was.
export function StoryPage({ id, player, onClose, onOpenHost }) {
  const ref = useRef(null);
  const titleId = useId();
  const drag = useSheetDrag();
  const { story, failed, retry } = useStory(id);
  // The story whose words are under the bar, which then takes a hairline.
  const [scrolled, setScrolled] = useState(null);
  useModal(ref, ".story-title");
  // Another story, or this one arriving, is read from its title.
  const ready = Boolean(story);
  useEffect(() => {
    ref.current.querySelector(".story-title")?.focus({ preventScroll: true });
  }, [id, ready]);
  useEffect(() => {
    track("story_open", { story_id: id });
  }, [id]);

  const leave = () => {
    const moves = sheetControls(ref.current.querySelector(".story-sheet"));
    if (moves && !moves.gone() && window.matchMedia("(max-width: 559px)").matches) moves.leave();
    else onClose();
  };
  return (
    <dialog
      ref={ref}
      className="story-page"
      data-routed=""
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
    >
      <div className="story-clip">
        <div className="story-sheet" ref={drag}>
          <header className="story-bar" data-scrolled={scrolled === id || undefined}>
            <button className="icon-button" onClick={leave} aria-label="Close story">
              <span className="watch-close-phone">
                <Icon name="chevD" size={24} />
              </span>
              <span className="watch-close-wide">
                <Icon name="back" size={20} />
              </span>
            </button>
            {story && (
              <>
                <SaveButton type="stories" item={story} name={story.title} />
                <button
                  className="icon-button"
                  onClick={() => share(story.title, story.title, story.url)}
                  aria-label="Share story"
                >
                  <Icon name="shareAlt" size={20} />
                </button>
              </>
            )}
          </header>
          <div
            key={id}
            className="story-scroll"
            onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4 ? id : null)}
          >
            {story ? (
              <Story story={story} titleId={titleId} onOpenHost={onOpenHost} />
            ) : (
              <Waiting titleId={titleId} failed={failed} onRetry={retry} />
            )}
          </div>
          <FootBlur />
        </div>
      </div>
      {player}
      <Toast inModal />
    </dialog>
  );
}

function Story({ story, titleId, onOpenHost }) {
  const { stories } = useStories();
  const more = stories.filter((s) => s.id !== story.id).slice(0, MORE);

  // A World Cafe story is about an episode: heard in the app while the
  // archive has it, else on NPR's own page.
  const archive = useArchive(story.topic === "World Cafe");
  const episode = useFeatures().archive && episodeFor(story, archive.episodes);
  const npr = nprPlayer(story.words);

  return (
    <article className="story">
      <h2 id={titleId} className="story-title" tabIndex={-1}>
        {story.title}
      </h2>
      {story.summary && <p className="story-summary">{story.summary}</p>}
      <p className="story-line">
        <StoryLine story={story} />
      </p>
      {episode ? (
        <Hear episode={episode} title="Hear the episode" />
      ) : (
        npr && <StoryLink href={npr} title="Hear the episode" at="npr.org" />
      )}
      <Lead key={story.id} story={story} />
      {story.author && <Writer name={story.author} onOpenHost={onOpenHost} />}
      <StoryBody story={story} skip={npr} />
      <StoryLink href={story.url} title="Open" at="xpn.org" />
      {more.length > 0 && (
        <section className="story-more">
          <h3>More stories</h3>
          <div className="video-grid">
            {more.map((s) => (
              <StoryCard key={s.id} story={s} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

// Its photo, the one the list showed standing in until it has loaded, and
// who took it. One that can't load leaves the story to its words.
function Lead({ story }) {
  const [failed, setFailed] = useState(false);
  if (!story.photo || failed) return null;
  return (
    <figure className="story-lead">
      <img
        src={story.photo}
        alt={story.alt}
        style={{ backgroundImage: `url("${story.thumb}")` }}
        onError={() => setFailed(true)}
      />
      {story.credit && <figcaption>{story.credit}</figcaption>}
    </figure>
  );
}

// Who wrote it. One of the station's hosts has a face, and a page to open.
function Writer({ name, onOpenHost }) {
  const host = hostNamed(name);
  if (!host)
    return (
      <p className="story-by">
        <span>
          By <b>{name}</b>
        </span>
      </p>
    );
  return (
    <button className="story-by" onClick={() => onOpenHost(host.slug)}>
      {host.img && (
        <span className="story-face">
          <img src={host.img} alt="" />
        </span>
      )}
      <span>
        By <b>{name}</b>
        {SHOWS[host.shows?.[0]] && <small>Host of {SHOWS[host.shows[0]].name}</small>}
      </span>
    </button>
  );
}

// Opened from a link: on its way, or not to be had.
function Waiting({ titleId, failed, onRetry }) {
  if (failed)
    return (
      <div className="story">
        <h2 id={titleId} className="story-title sr-only" tabIndex={-1}>
          Story
        </h2>
        {failed === "gone" ? (
          <Empty icon="navStories" title="This story is no longer on xpn.org" />
        ) : (
          <Empty
            icon="navStories"
            title="This story couldn’t be loaded"
            action="Try again"
            onAction={onRetry}
          >
            Please try again in a few minutes.
          </Empty>
        )}
      </div>
    );
  return (
    <div className="story" role="status">
      <h2 id={titleId} className="story-title sr-only" tabIndex={-1}>
        Loading the story…
      </h2>
      <span className="skeleton-lines" aria-hidden="true">
        <span className="skeleton-block skeleton-line" />
        <span className="skeleton-block skeleton-line" />
      </span>
      <span className="story-lead skeleton-block" aria-hidden="true" />
    </div>
  );
}
