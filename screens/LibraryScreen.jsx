import { useState } from "react";
import { counted, searchFold } from "../text.js";
import { Icon, Segmented, Empty, SearchField, share } from "../ui.jsx";
import { SHOWS } from "../catalog.js";
import { useAskedForSaved, useFavoriteItems } from "../favorites.js";
import { useConcertDay } from "../hooks/useConcerts.js";
import { inShowOrder } from "../concerts.js";
import { StoryCard } from "../components/StoryCard.jsx";
import { VideoCard } from "../components/VideoCard.jsx";
import { EpisodeRow, ShowHead } from "../components/Archive.jsx";
import { SaveButton } from "../components/SaveButton.jsx";
import { TrackRow } from "../components/TrackRow.jsx";
import { ConcertList } from "../components/ConcertRow.jsx";
import { calendarIsNative, downloadIcs } from "../calendar.js";
import { useFeatures } from "../features.js";
import { savedShowGroups } from "../saved-shows.js";
import { tap } from "../haptics.js";
import { YouTubeSubscribe } from "../components/SocialLinks.jsx";
import { PLAYLIST_URL } from "../links.js";

// Empty-state copy and the screen each category's call to action opens.
const EMPTY = {
  songs: {
    icon: "music",
    action: "Go to Listen",
    target: "listen",
    text: "Tap the heart beside a song to save it here.",
  },
  shows: {
    icon: "navShows",
    action: "Go to Shows",
    target: "shows",
    text: "Follow a show to keep its schedule here and get reminders, or save an episode to listen later.",
  },
  concerts: {
    icon: "navConcerts",
    action: "Go to Concerts",
    target: "concerts",
    text: "Tap the heart on a concert to keep it here until the show.",
  },
  // Named as in Discover and on Listen.
  stories: {
    label: "Read",
    icon: "navStories",
    action: "Find stories",
    target: "stories",
    text: "Tap the heart on a story to keep it here, to read even without signal.",
  },
  videos: {
    icon: "video",
    action: "Find videos",
    target: "videos",
    text: "Tap the heart on a video to keep it here.",
  },
};

// What a search looks through: a song's album too, and where a concert is.
const searchText = ({ title, artist, album, name, showName, author, topic, venue, city }) =>
  searchFold(
    [title, artist, album, name, showName, author, topic, venue, city].filter(Boolean).join(" "),
  );

export function LibraryScreen({ visit = 0, onOpenShow, onOpenVideo, onNavigate }) {
  const [type, setType] = useState("songs");
  const [query, setQuery] = useState("");
  // Asked for from outside (the first save's View): that list, whole. A saved
  // episode is under its show.
  const asked = useAskedForSaved();
  const [answered, setAnswered] = useState(null);
  if (asked !== answered) {
    setAnswered(asked);
    setType(asked.type === "episodes" ? "shows" : asked.type);
    setQuery("");
  }
  const songs = useFavoriteItems("songs");
  const shows = useFavoriteItems("shows");
  const episodes = useFavoriteItems("episodes");
  const concertsSaved = useFavoriteItems("concerts");
  const stories = useFavoriteItems("stories");
  const videos = useFavoriteItems("videos");
  const today = useConcertDay();

  // Each feature here is on only when the build has it and the station
  // hasn't switched it off (features.js).
  const features = useFeatures();
  const q = searchFold(query.trim());
  // Followed shows and saved episodes, together: one list per show.
  const showGroups = savedShowGroups({
    followed: shows,
    episodes: features.archive ? episodes : [],
    catalog: SHOWS,
    query: q,
  });
  const items = {
    songs,
    shows: showGroups,
    ...(features.stories && { stories }),
    ...(features.videos && { videos }),
    // Saved with their details, so they show even while the feed is down;
    // past dates drop off.
    ...(features.concerts ? { concerts: concertsSaved.filter((c) => c.date >= today) } : {}),
  };
  const category = items[type] ? type : "songs";
  // Show groups arrive searched already.
  const filtered =
    category === "shows"
      ? showGroups
      : items[category].filter((item) => q.split(/\s+/).every((w) => searchText(item).includes(w)));
  const empty = EMPTY[category];
  // Search only the selected category. Keep the field while a search is active.
  const canSearch = Boolean(query) || items[category].length > 0;

  // A category is chosen by its tab, and appears at once.
  const choose = (next) => {
    tap("selection");
    setType(next);
    setQuery("");
  };
  const shareSongs = () =>
    share(
      "My WXPN discoveries",
      filtered.map((t) => `${t.title} — ${t.artist}`).join("\n"),
      PLAYLIST_URL,
    );

  return (
    <>
      <div className="toolbar">
        <h1>Favorites</h1>
        <Segmented
          label="Favorites category"
          value={category}
          onChange={choose}
          options={Object.keys(items).map((key) => ({
            value: key,
            label: EMPTY[key].label || key[0].toUpperCase() + key.slice(1),
          }))}
        />
        {canSearch && (
          <SearchField value={query} onChange={setQuery} placeholder={`Search saved ${category}`} />
        )}
      </div>
      {/* The app keeps Favorites alive behind the other tabs. Each time it
            comes back to the front (`visit`, from App) its list is drawn
            afresh from what is saved now, so a song hearted on Listen is
            there at once: iPhone's web view could keep showing the list as
            it was until the tab was switched. */}
      <div key={`${category}-${visit}`} className="tab-pane">
        <p className="sr-only" role="status">
          {counted(filtered.length, `saved ${category}`)}
          {q ? " match your search" : ""}
        </p>
        {/* No "saved on this device" label over the list: Settings ›
              Privacy says where favorites are kept. */}
        {category === "concerts" && items.concerts.length > 1 && !calendarIsNative() && (
          <button className="prompt-row" onClick={() => downloadIcs(items.concerts)}>
            <Icon name="calendar" size={18} />
            <span>Add all {items.concerts.length} concerts to your calendar</span>
            <Icon name="chev" size={16} />
          </button>
        )}
        {!filtered.length ? (
          <Empty
            icon={empty.icon}
            title={q ? "No matching favorites" : `No saved ${category} yet`}
            action={q ? "Clear search" : empty.action}
            onAction={() => (q ? setQuery("") : onNavigate(empty.target))}
            link={!q}
          >
            {q ? "Try a different name." : empty.text}
          </Empty>
        ) : category === "songs" ? (
          <>
            <div className="saved-songs">
              {filtered.map((t) => (
                <TrackRow key={t.id} track={t} />
              ))}
            </div>
            <button className="text-button share-songs" onClick={shareSongs}>
              <Icon name="shareAlt" size={17} />
              {q ? `Share ${counted(filtered.length, "matching songs")}` : "Share your saved songs"}
            </button>
          </>
        ) : category === "shows" ? (
          <div className="archive-list saved-shows">
            {filtered.map((group) => (
              <SavedShow key={group.id} group={group} onOpenShow={onOpenShow} />
            ))}
          </div>
        ) : category === "concerts" ? (
          <ConcertList concerts={inShowOrder(filtered)} />
        ) : (
          <>
            <div className="video-grid saved-videos">
              {filtered.map((item) => (
                <div className="saved-video" key={item.id}>
                  {category === "stories" ? (
                    <StoryCard story={item} />
                  ) : (
                    <VideoCard video={item} onWatch={onOpenVideo} />
                  )}
                  <SaveButton
                    type={category}
                    item={item}
                    name={item.title || item.artist || item.name}
                  />
                </div>
              ))}
            </div>
            {!q && category === "videos" && <YouTubeSubscribe />}
          </>
        )}
      </div>
    </>
  );
}

// One show in Favorites › Shows: the show at the head, its heart full if
// it's followed, empty if only episodes are saved, then those episodes.
function SavedShow({ group, onOpenShow }) {
  const { id, show, followed, episodes } = group;
  const headId = `saved-show-${id}`;
  return (
    <section className="archive-show" aria-labelledby={headId}>
      <ShowHead
        id={id}
        show={show}
        headId={headId}
        line={
          followed
            ? [show.times?.[0], show.host].filter(Boolean).join(" · ") || "Following"
            : "Not following"
        }
        onOpen={onOpenShow}
      />
      {episodes.map((ep) => (
        <EpisodeRow key={ep.id} episode={ep} />
      ))}
    </section>
  );
}
