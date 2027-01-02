import { useState } from "react";
import { counted } from "../text.js";
import { Icon, Art, Segmented, NoMatches, SearchField } from "../ui.jsx";
import { SHOW_DIRECTORY, scheduleForDay, onAirAt } from "../catalog.js";
import { slotOver } from "../schedule.js";
import { DAYS, easternParts, clockLabel } from "../time.js";
import { ShowCard, showHold } from "../components/ShowCard.jsx";
import { useNow } from "../hooks/useNow.js";
import { ArchiveList } from "../components/Archive.jsx";
import { useFeatures } from "../features.js";
import { tap } from "../haptics.js";
import { PullToRefresh } from "../components/PullToRefresh.jsx";
import { loadArchive } from "../archive.js";
import { foldName } from "../hosts.js";
import { HostsView } from "../components/Hosts.jsx";

// Case and apostrophes folded, so "dave's" finds "Dave’s World".
const matchesQuery = (query) => {
  const q = foldName(query.trim());
  return (show) => !q || foldName(`${show.name} ${show.host}`).includes(q);
};

export function ShowsScreen({ onOpen, onOpenHost }) {
  // The week's schedule first (what's on today, the show on air marked), then
  // all shows, the station's hosts, and (when the build has it and the
  // station hasn't switched it off: features.js) the audio archive.
  const modes = ["Schedule", "All shows", "Hosts", ...(useFeatures().archive ? ["Archive"] : [])];
  const [chosen, setMode] = useState("Schedule");
  const mode = modes.includes(chosen) ? chosen : "Schedule";
  const now = new Date(useNow());
  const today = easternParts(now).day;
  const onAirNow = onAirAt(now);
  const [day, setDay] = useState(today);
  // The screen stays mounted for the life of the app, so when the date
  // turns over, the schedule moves to the new today only when it was showing today.
  const [seenToday, setSeenToday] = useState(today);
  // Today opens at the show on now: what is over is folded away over it.
  const [earlier, setEarlier] = useState(false);
  const isOver = slotOver(easternParts(now).time);
  if (seenToday !== today) {
    setSeenToday(today);
    if (day === seenToday) setDay(today);
    setEarlier(false);
  }
  const [showQuery, setShowQuery] = useState("");
  const [archiveQuery, setArchiveQuery] = useState("");
  // The schedule, directory and hosts share the same subject. Episode
  // search is a different domain and keeps its own query.
  const query = mode === "Archive" ? archiveQuery : showQuery;
  const setQuery = mode === "Archive" ? setArchiveQuery : setShowQuery;
  // A view, and on the schedule a day, is chosen by its key and appears at
  // once. (No sideways swipes: one that decided only when the finger lifted
  // never followed it, and on the schedule it meant two things.)
  const choose = (next) => {
    tap("selection");
    setMode(next);
  };
  const chooseDay = (next) => {
    tap("selection");
    setDay(next);
  };
  // Today's slot, not one that began yesterday and runs past midnight (whose
  // start is before today's): the same show's slot later today isn't on yet.
  const isOnAir = (slot, d) =>
    d === today &&
    onAirNow?.show.id === slot.show.id &&
    onAirNow.slot.start === slot.start &&
    onAirNow.start >= 0;
  const matches = matchesQuery(query);
  const shows = SHOW_DIRECTORY.filter(matches);
  const slots = scheduleForDay(day).filter((slot) => matches(slot.show));
  // Searching the schedule searches the whole week, from today, by day: a
  // host's or show's every airing, not only the chosen day's.
  const searching = Boolean(query.trim());
  const week = searching
    ? [...DAYS.slice(DAYS.indexOf(today)), ...DAYS.slice(0, DAYS.indexOf(today))]
        .map((d) => ({ day: d, slots: scheduleForDay(d).filter((slot) => matches(slot.show)) }))
        .filter((d) => d.slots.length)
    : [{ day, slots }];
  const weekCount = week.reduce((n, d) => n + d.slots.length, 0);
  return (
    <>
      <div className="toolbar">
        <h1>Shows</h1>
        <Segmented label="Browse shows" value={mode} onChange={choose} options={modes} />
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={mode === "Archive" ? "Search episodes" : "Search shows and hosts"}
        />
      </div>
      <div key={mode} className="tab-pane">
        {/* A count is news only in answer to a search; on opening a view,
            a screen reader would read it out unasked. The region stays, so
            the first search's count is heard. */}
        {(mode === "All shows" || mode === "Schedule") && (
          <p className="sr-only" role="status">
            {!searching
              ? ""
              : mode === "All shows"
                ? counted(shows.length, "matching shows")
                : `${counted(weekCount, "matching airings")} this week`}
          </p>
        )}
        {mode === "Archive" && <PullToRefresh onRefresh={() => loadArchive({ force: true })} />}
        {mode === "Archive" ? (
          <ArchiveList query={query} onOpenShow={onOpen} onClearQuery={() => setQuery("")} />
        ) : mode === "Hosts" ? (
          <HostsView query={query} onOpenHost={onOpenHost} onClearQuery={() => setQuery("")} />
        ) : mode === "All shows" ? (
          shows.length ? (
            <div className="show-grid all-shows">
              {shows.map((show) => (
                <ShowCard key={show.id} show={show} onOpen={onOpen} />
              ))}
            </div>
          ) : (
            <NoMatches title="No shows found" onClear={() => setQuery("")}>
              Try a different show or host name.
            </NoMatches>
          )
        ) : (
          <>
            {!searching && (
              <div className="choices days" role="group" aria-label="Schedule day">
                {DAYS.map((d) => (
                  <button
                    className={d === today ? "today" : undefined}
                    aria-pressed={d === day}
                    aria-label={d === today ? `${d}, today` : d}
                    key={d}
                    onClick={() => chooseDay(d)}
                  >
                    {d.slice(0, 3)}
                  </button>
                ))}
              </div>
            )}
            <div>
              {weekCount ? (
                week.map(({ day: d, slots: daySlots }, i) => {
                  const folds = !searching && d === today && daySlots.some(isOver);
                  const shown = folds && !earlier ? daySlots.filter((s) => !isOver(s)) : daySlots;
                  return (
                    <div key={d} className="tab-pane">
                      <div className="section-heading schedule-heading">
                        <h2>{searching && d === today ? `${d}, today` : d}</h2>
                        {i === 0 && <span className="subtle">All times Eastern</span>}
                      </div>
                      {folds && (
                        <button
                          className="text-button schedule-earlier"
                          aria-expanded={earlier}
                          onClick={() => setEarlier(!earlier)}
                        >
                          Earlier today
                          <Icon name="chevD" size={18} />
                        </button>
                      )}
                      <div>
                        {shown.map((slot) => (
                          <button
                            ref={showHold(slot.show, onOpen)}
                            className={`schedule-row ${isOnAir(slot, d) ? "on-air-row" : ""}`}
                            key={`${slot.show.id}-${slot.start}`}
                            onClick={() => onOpen(slot.show.id)}
                          >
                            <time>
                              {clockLabel(slot.start)}
                              <span className="sr-only"> to </span>
                              <small>{clockLabel(slot.end)}</small>
                            </time>
                            <Art src={slot.show.img} alt="" loading="lazy" />
                            <span className="schedule-info">
                              {isOnAir(slot, d) && <span className="on-now">On now</span>}
                              <strong>{slot.show.name}</strong>
                              {slot.show.host && <span>{slot.show.host}</span>}
                              <small className="schedule-desc">{slot.show.desc}</small>
                            </span>
                            <Icon name="chev" size={20} />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              ) : (
                <NoMatches title="Nothing on this week" onClear={() => setQuery("")}>
                  Try a different show or host name.
                </NoMatches>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
