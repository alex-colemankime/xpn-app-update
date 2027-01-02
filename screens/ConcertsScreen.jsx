import { useState } from "react";
import { counted } from "../text.js";
import {
  Icon,
  Empty,
  Modal,
  MoreButton,
  PromptLink,
  SearchField,
  Segmented,
  SkeletonList,
} from "../ui.jsx";
import { useFavoriteItems } from "../favorites.js";
import {
  concertsByLikedArtists,
  setLikedOnly,
  useLikedOnly,
  useLikedViewRequest,
} from "../concert-alerts.js";
import { ConcertList } from "../components/ConcertRow.jsx";
import { RangeCalendar } from "../components/RangeCalendar.jsx";
import { useConcertDay } from "../hooks/useConcerts.js";
import { calendarEnd, filterConcerts, inShowOrder, rangeLabel } from "../concerts.js";
import { CALENDAR_URL, SUBMIT_CONCERT_URL } from "../links.js";
import { mediumDay, shiftDate } from "../time.js";
import { tap } from "../haptics.js";
import { NewsletterPrompt } from "../components/Newsletter.jsx";
import { PullToRefresh } from "../components/PullToRefresh.jsx";

// Twenty concerts at first, twenty more with each "Show more".
const PAGE = 20;

// The calendar's views. Weekend is a choice of dates, as the ones in Filters
// are: either lets the other go.
const VIEWS = [
  { value: "all", label: "All" },
  { value: "weekend", label: "Weekend" },
  { value: "welcomes", label: "WXPN Welcomes" },
  { value: "fan", label: "Free at Noon" },
];
const NO_RANGE = { from: "", to: "" };
const NO_FILTERS = {
  query: "",
  view: "all",
  when: "all",
  range: NO_RANGE,
  regions: [],
  savedOnly: false,
};

// With no listings to show, the way to the full calendar on xpn.org.
const CalendarEmpty = ({ title, children }) => (
  <div className="empty-state">
    <Icon name="navConcerts" size={32} />
    <h2>{title}</h2>
    <p>{children}</p>
    <a className="secondary-button" href={CALENDAR_URL} target="_blank" rel="noreferrer">
      See the concert calendar on xpn.org
    </a>
  </div>
);

// Choices of which any number can be on.
const Choices = ({ label, options }) => (
  <div className="choices" role="group" aria-label={label}>
    {options.map((o) => (
      <button key={o.label} aria-pressed={o.on} onClick={o.toggle}>
        {o.label}
      </button>
    ))}
  </div>
);

export function ConcertsScreen({ result }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const { query, view, when, range, regions, savedOnly } = filters;
  const [shown, setShown] = useState(PAGE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // A new filter starts the list from the top.
  const change = (next) => {
    setFilters((f) => ({ ...f, ...next }));
    setShown(PAGE);
  };
  const saved = useFavoriteItems("concerts");
  const savedIds = new Set(saved.map((c) => c.id));
  // Concerts by artists of the songs the listener saved (concert-alerts.js);
  // "only these" can be turned on from an alert as well as from Filters.
  const songs = useFavoriteItems("songs");
  const likedOnly = useLikedOnly();
  // An alert's View: every other filter let go, from the top
  // (concert-alerts.js, showLikedConcerts).
  const viewRequest = useLikedViewRequest();
  const [viewHandled, setViewHandled] = useState(viewRequest);
  if (viewHandled !== viewRequest) {
    setViewHandled(viewRequest);
    change(NO_FILTERS);
  }
  const { source, more, partial, stale, through } = result;
  const today = useConcertDay();
  const concerts = result.concerts.filter((concert) => concert.date >= today);

  // Regions with the most concerts first.
  const counts = new Map();
  for (const c of concerts) for (const r of c.regions) counts.set(r, (counts.get(r) || 0) + 1);
  for (const region of regions) if (!counts.has(region)) counts.set(region, 0);
  const everyRegion = [...counts].sort((a, b) => b[1] - a[1]).map(([r]) => r);

  const likedIds = new Set(concertsByLikedArtists(concerts, songs).map((m) => m.concert.id));
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = inShowOrder(
    filterConcerts(likedOnly ? concerts.filter((c) => likedIds.has(c.id)) : concerts, {
      words,
      when: view === "weekend" ? view : when,
      range,
      today,
      regions,
      tags: [view, savedOnly && "saved"],
      savedIds,
    }),
  );
  // The search and Filters let go; the view stays.
  const reset = () => {
    change({ ...NO_FILTERS, view });
    setLikedOnly(false);
  };
  // Filters' own key: the search stays as typed.
  const clearFilters = () => {
    change({ ...NO_FILTERS, view, query });
    setLikedOnly(false);
  };
  // What Filters holds that is in use.
  const inSheet =
    (when !== "all" ? 1 : 0) + regions.length + (savedOnly ? 1 : 0) + (likedOnly ? 1 : 0);
  const searched = words.length > 0 || inSheet > 0;
  // What the key beside the count lets go of.
  const clearWords = !inSheet
    ? "Clear search"
    : words.length
      ? "Clear search and filters"
      : "Clear filters";
  const narrowed = searched || view !== "all";
  const found = `${filtered.length.toLocaleString("en-US")} of ${counted(concerts.length, "concerts")}`;
  const chooseView = (next) => {
    tap("selection");
    change({ view: next, ...(next === "weekend" && { when: "all", range: NO_RANGE }) });
  };
  const chooseDates = (next, nextRange = NO_RANGE) =>
    change({ when: next, range: nextRange, view: view === "weekend" ? "all" : view });
  const dateChoice = (id, label) => ({
    label,
    on: when === id,
    toggle: () => chooseDates(when === id ? "all" : id),
  });
  // What the calendar marks: the days picked on it, or those of a choice.
  const lastDay = { today, week: shiftDate(today, 6) }[when];
  const days = lastDay ? { from: today, to: lastDay } : range;
  const concertDays = new Set(concerts.map((c) => c.date));
  const visible = filtered.slice(0, shown);

  // In the Filters sheet and, on a wide screen, beside the list.
  const choices = (
    <>
      <div>
        <h3 className="filter-label">
          Dates {when === "range" && <span>{rangeLabel(range)}</span>}
        </h3>
        <Choices
          label="Dates"
          options={[dateChoice("today", "Today"), dateChoice("week", "Next 7 days")]}
        />
        <RangeCalendar
          from={days.from}
          to={days.to}
          min={today}
          max={calendarEnd(today)}
          has={concertDays}
          onChange={(next) => chooseDates(next.from ? "range" : "all", next)}
        />
      </div>
      {everyRegion.length > 0 && (
        <div>
          <h3 className="filter-label">Where</h3>
          <Choices
            label="Where"
            options={everyRegion.map((r) => ({
              label: r,
              on: regions.includes(r),
              toggle: () =>
                change({
                  regions: regions.includes(r) ? regions.filter((x) => x !== r) : [...regions, r],
                }),
            }))}
          />
        </div>
      )}
      {(saved.length > 0 || savedOnly || likedIds.size > 0 || likedOnly) && (
        <div>
          <h3 className="filter-label">Show only</h3>
          <Choices
            label="Show only"
            options={[
              (likedIds.size > 0 || likedOnly) && {
                label: "Artists you like",
                on: likedOnly,
                toggle: () => {
                  setLikedOnly(!likedOnly);
                  setShown(PAGE);
                },
              },
              (saved.length > 0 || savedOnly) && {
                label: "Saved",
                on: savedOnly,
                toggle: () => change({ savedOnly: !savedOnly }),
              },
            ].filter(Boolean)}
          />
        </div>
      )}
    </>
  );

  let body;
  if (source === "loading" || (more && !filtered.length)) {
    // Rows in the shape of the listings, so the list appears in place. Also
    // while what a filter asks for may still be on its way.
    body = (
      <SkeletonList label="Loading concerts…" count={6} rowClass="track-row concert-skeleton" />
    );
  } else if (source === "unconfigured") {
    body = (
      <CalendarEmpty title="Find your next show">
        WXPN’s full concert calendar, including WXPN Welcomes shows, is on xpn.org.
      </CalendarEmpty>
    );
  } else if (source === "error") {
    body = (
      <Empty
        icon="navConcerts"
        title="The concert calendar is unavailable"
        action="Try again"
        onAction={result.retry}
      >
        Please try again in a few minutes, or see the calendar on{" "}
        <a href={CALENDAR_URL} target="_blank" rel="noreferrer">
          xpn.org
        </a>
        .
      </Empty>
    );
  } else if (!concerts.length) {
    body = (
      <CalendarEmpty
        title={partial || stale ? "No listings available yet" : "No upcoming concerts listed"}
      >
        The calendar on xpn.org may list more.
      </CalendarEmpty>
    );
  } else if (!filtered.length) {
    body = (
      <Empty
        icon="navConcerts"
        title={
          partial || stale
            ? "No matches in the available listings"
            : searched
              ? "No concerts match"
              : "None listed right now"
        }
        action={searched ? clearWords : "See all concerts"}
        onAction={searched ? reset : () => chooseView("all")}
      >
        {searched
          ? "Try another artist, venue or date."
          : "New shows are added to the calendar all the time."}
      </Empty>
    );
  } else {
    body = (
      <>
        {/* Screen readers hear the count from the status line above the list. */}
        {searched && (
          <p className="concert-count">
            {!more && <span aria-hidden="true">{found}</span>}
            <button className="text-button" onClick={reset}>
              {clearWords}
            </button>
          </p>
        )}
        <ConcertList concerts={visible} />
        {filtered.length > shown && (
          <div className="list-more">
            <MoreButton onClick={() => setShown(shown + PAGE)}>Show more concerts</MoreButton>
          </div>
        )}
        {/* xpn.org's own submission form (no account needed). */}
        <PromptLink
          href={SUBMIT_CONCERT_URL}
          title="Playing a show?"
          note="Get it on WXPN’s calendar"
        />
        <PromptLink href={CALENDAR_URL} title="The full calendar" note="Every listing on xpn.org" />
        <NewsletterPrompt />
      </>
    );
  }

  return (
    <>
      <PullToRefresh onRefresh={result.refresh} />
      {/* How many are listed, for screen readers: always here once the
          calendar has loaded, so a filter that leaves none says so too. No
          number, here or on screen, until every concert is in (`more`). */}
      {concerts.length > 0 && (
        <p className="sr-only" role="status" id="concert-results">
          {more ? null : narrowed ? found : `${counted(concerts.length, "concerts")} listed`}
        </p>
      )}
      <div className="toolbar">
        <h1>Concerts</h1>
        <Segmented label="Which concerts" value={view} onChange={chooseView} options={VIEWS} />
        {concerts.length > 0 && (
          <SearchField
            value={query}
            onChange={(next) => change({ query: next })}
            placeholder="Search concerts"
          >
            <button
              className="filters-button"
              aria-haspopup="dialog"
              onClick={() => setFiltersOpen(true)}
            >
              <Icon name="filter" size={18} />
              Filters
              {/* It opens a sheet rather than switching on, so it says how
                  many of its filters are in use instead of "pressed". */}
              {inSheet > 0 && (
                <span className="filter-count">
                  {inSheet}
                  <span className="sr-only"> in use</span>
                </span>
              )}
            </button>
          </SearchField>
        )}
      </div>
      {filtersOpen && (
        <Modal title="Filters" onClose={() => setFiltersOpen(false)} className="filter-sheet">
          <div className="detail-body with-actions filter-options">
            {choices}
            <div className="sheet-actions">
              {inSheet > 0 && (
                <button className="text-button" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
              <button className="primary-button" onClick={() => setFiltersOpen(false)}>
                {/* None match: the key still closes the sheet, but doesn't
                    offer zero of something. */}
                {!more && !filtered.length
                  ? "No concerts match"
                  : `Show ${more ? "concerts" : counted(filtered.length, "concerts")}`}
              </button>
            </div>
          </div>
        </Modal>
      )}
      <div className="concert-page">
        <div>
          {partial && (
            <p className="info-note concert-partial">
              <span role="status">
                Some concerts couldn’t load, so this list may be missing a few.
              </span>
              <button className="text-button" onClick={result.retry}>
                Try again
              </button>
            </p>
          )}
          {stale && (
            <p className="info-note concert-partial">
              <span role="status">
                The concert calendar couldn’t fully refresh, so this list may be out of date.
              </span>
              <button className="text-button" onClick={result.refresh}>
                Try again
              </button>
            </p>
          )}
          {through && (
            <p className="info-note concert-partial">
              <span>Showing concerts through {mediumDay(`${through}T12:00:00`)}.</span>
              <a className="text-button" href={CALENDAR_URL} target="_blank" rel="noreferrer">
                Full calendar
              </a>
            </p>
          )}
          {body}
        </div>
        {concerts.length > 0 && (
          <section className="concert-filters filter-options" aria-labelledby="filters-heading">
            <h2 className="sr-only" id="filters-heading">
              Filters
            </h2>
            {choices}
          </section>
        )}
      </div>
    </>
  );
}
