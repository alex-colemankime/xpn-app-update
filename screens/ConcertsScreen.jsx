import { useState } from "react";
import { counted } from "../text.js";
import { Icon, Empty, Modal, MoreButton, PromptLink, SearchField, SkeletonList } from "../ui.jsx";
import { useFavoriteItems } from "../favorites.js";
import {
  concertsByLikedArtists,
  setLikedOnly,
  useLikedOnly,
  useLikedViewRequest,
} from "../concert-alerts.js";
import { ConcertList } from "../components/ConcertRow.jsx";
import { RangeCalendar } from "../components/RangeCalendar.jsx";
import { calendarEnd, easternToday, filterConcerts, inShowOrder, rangeLabel } from "../concerts.js";
import { CALENDAR_URL, SUBMIT_CONCERT_URL } from "../links.js";
import { mediumDay } from "../time.js";
import { NewsletterPrompt } from "../components/Newsletter.jsx";
import { PullToRefresh } from "../components/PullToRefresh.jsx";

// Twenty concerts at first, twenty more with each "Show more".
const PAGE = 20;

// The quick filters under the search: two date ranges (one at a time, as are
// Next 7 days and dates picked in Filters) and the station's own shows. None
// chosen: every date, every concert.
const NEXT_WEEK = "Next 7 days";
const STATION_FILTERS = [
  { id: "welcomes", label: "WXPN Welcomes" },
  { id: "fan", label: "Free at Noon" },
];
const NO_RANGE = { from: "", to: "" };
const NO_FILTERS = { query: "", when: "all", range: NO_RANGE, regions: [], tags: [] };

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

// One quick filter: on or off, in ink when on.
const QuickFilter = ({ on, onClick, children }) => (
  <button aria-pressed={on} onClick={onClick}>
    {children}
  </button>
);

// Where and what: a list of choices, any number at once, each with a box
// that takes a check.
function CheckGroup({ label, options, value, onChange }) {
  return (
    <div className="filter-checks" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            key={o.id}
            className="filter-check"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])}
          >
            <span className="filter-box" aria-hidden="true">
              {on && <Icon name="check" size={14} />}
            </span>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function ConcertsScreen({ result }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const { query, when, range, regions, tags } = filters;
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
  const { concerts, source, more, partial, stale, through } = result;
  const today = easternToday();

  // Regions with the most concerts first.
  const counts = new Map();
  for (const c of concerts) for (const r of c.regions) counts.set(r, (counts.get(r) || 0) + 1);
  const regionOptions = [...counts].sort((a, b) => b[1] - a[1]).map(([r]) => ({ id: r, label: r }));

  const likedIds = new Set(concertsByLikedArtists(concerts, songs).map((m) => m.concert.id));
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = inShowOrder(
    filterConcerts(likedOnly ? concerts.filter((c) => likedIds.has(c.id)) : concerts, {
      words,
      when,
      range,
      today,
      regions,
      tags,
      savedIds,
    }),
  );
  const reset = () => {
    change(NO_FILTERS);
    setLikedOnly(false);
  };
  const narrowed = Boolean(
    words.length || when !== "all" || regions.length || tags.length || likedOnly,
  );
  // What Filters holds that is in use: Next 7 days or picked dates, the
  // regions, Saved and artists you like.
  const inSheet =
    (when === "week" || when === "range" ? 1 : 0) +
    regions.length +
    (tags.includes("saved") ? 1 : 0) +
    (likedOnly ? 1 : 0);
  // A date filter replaces any other (the chosen one again lets it go).
  const chooseWhen = (id) => change({ when: when === id ? "all" : id, range: NO_RANGE });
  const toggleTag = (id) =>
    change({ tags: tags.includes(id) ? tags.filter((t) => t !== id) : [...tags, id] });
  const visible = filtered.slice(0, shown);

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
      <CalendarEmpty title="No upcoming concerts listed">
        The calendar on xpn.org may list more.
      </CalendarEmpty>
    );
  } else if (!filtered.length) {
    body = (
      <Empty icon="navConcerts" title="No concerts match" action="Clear filters" onAction={reset}>
        Try another artist, venue or date.
      </Empty>
    );
  } else {
    body = (
      <>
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
              The concert calendar couldn’t be reached, so this list may be out of date.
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
        <ConcertList
          concerts={visible}
          aside={
            narrowed && (
              <>
                {/* Shown once a filter is on; screen readers hear the count
                    from the status line above the list. */}
                {!more && (
                  <span aria-hidden="true">
                    {filtered.length} of {concerts.length}
                  </span>
                )}
                <button className="text-button" onClick={reset}>
                  Clear
                </button>
              </>
            )
          }
        />
        {filtered.length > shown && (
          <div className="list-more">
            <MoreButton onClick={() => setShown(shown + PAGE)}>Show more concerts</MoreButton>
          </div>
        )}
        {/* xpn.org's own submission form (no account needed). */}
        <PromptLink
          href={SUBMIT_CONCERT_URL}
          icon="calendarAdd"
          title="Playing a show?"
          note="Submit a concert or event to WXPN’s calendar"
        />
        <PromptLink
          href={CALENDAR_URL}
          icon="navConcerts"
          title="The full calendar"
          note="Every listing on xpn.org"
        />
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
          {more
            ? null
            : narrowed
              ? `${filtered.length} of ${counted(concerts.length, "concerts")}`
              : `${counted(concerts.length, "concerts")} listed`}
        </p>
      )}
      <div className="toolbar">
        <h1>Concerts</h1>
        {/* Filters at the end of the search, where it is found. */}
        {concerts.length > 0 && (
          <div className="concert-search">
            <SearchField
              value={query}
              onChange={(next) => change({ query: next })}
              placeholder="Search concerts"
            />
            <button
              className="filters-button"
              aria-haspopup="dialog"
              // It opens a sheet rather than switching on, so it says how
              // many of its filters are in use instead of "pressed".
              data-on={inSheet > 0 || undefined}
              onClick={() => setFiltersOpen(true)}
            >
              <Icon name="filter" size={18} />
              Filters
              {inSheet > 0 && (
                <span className="filter-count">
                  {inSheet}
                  <span className="sr-only"> in use</span>
                </span>
              )}
            </button>
          </div>
        )}
      </div>
      {concerts.length > 0 && (
        <div className="choices quick-filters" role="group" aria-label="Filter concerts">
          <QuickFilter on={when === "today"} onClick={() => chooseWhen("today")}>
            Today
          </QuickFilter>
          <QuickFilter on={when === "weekend"} onClick={() => chooseWhen("weekend")}>
            This weekend
          </QuickFilter>
          {STATION_FILTERS.map((t) => (
            <QuickFilter key={t.id} on={tags.includes(t.id)} onClick={() => toggleTag(t.id)}>
              {t.label}
            </QuickFilter>
          ))}
          <span className="quick-filters-fade" aria-hidden="true" />
        </div>
      )}
      {filtersOpen && (
        <Modal title="Filters" onClose={() => setFiltersOpen(false)} className="filter-sheet">
          <div className="detail-body with-actions filter-options">
            <div>
              <p className="filter-label">
                Dates
                {when === "range" && <span> · {rangeLabel(range)}</span>}
              </p>
              <CheckGroup
                label="When"
                options={[{ id: "week", label: NEXT_WEEK }]}
                value={when === "week" ? ["week"] : []}
                onChange={() => chooseWhen("week")}
              />
              <RangeCalendar
                from={range.from}
                to={range.to}
                min={today}
                max={calendarEnd(today)}
                onChange={(next) => change({ range: next, when: next.from ? "range" : "all" })}
              />
            </div>
            {regionOptions.length > 0 && (
              <div>
                <p className="filter-label">Where</p>
                <CheckGroup
                  label="Region"
                  options={regionOptions}
                  value={regions}
                  onChange={(next) => change({ regions: next })}
                />
              </div>
            )}
            {(saved.length > 0 || likedIds.size > 0 || likedOnly) && (
              <div>
                <p className="filter-label">Show only</p>
                <CheckGroup
                  label="Show only"
                  options={[
                    ...(likedIds.size || likedOnly
                      ? [{ id: "liked", label: "Artists you like" }]
                      : []),
                    ...(saved.length ? [{ id: "saved", label: "Saved" }] : []),
                  ]}
                  value={[
                    ...(likedOnly ? ["liked"] : []),
                    ...(tags.includes("saved") ? ["saved"] : []),
                  ]}
                  onChange={(next) => {
                    if (next.includes("liked") !== likedOnly) {
                      setLikedOnly(!likedOnly);
                      setShown(PAGE);
                    } else toggleTag("saved");
                  }}
                />
              </div>
            )}
            <div className="sheet-actions">
              {narrowed && (
                <button className="text-button" onClick={reset}>
                  Clear filters
                </button>
              )}
              <button className="primary-button" onClick={() => setFiltersOpen(false)}>
                Show {more ? "concerts" : counted(filtered.length, "concerts")}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {body}
    </>
  );
}
