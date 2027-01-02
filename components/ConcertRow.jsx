import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Icon, Modal, closeOnMenuBlur, fitCalendarMenu, focusFirstItem, share } from "../ui.jsx";
import { concertAge, concertPlace, requestAge, splitBill, subscribeAges } from "../concerts.js";
import { addToCalendar, calendarIsNative, downloadIcs, googleCalendarUrl } from "../calendar.js";
import { showToast } from "../toast.js";
import { MenuHead, MenuItem, MenuSave, shareFrom } from "./MenuItems.jsx";
import { SaveButton } from "./SaveButton.jsx";
import { holdable, openHoldMenu } from "../hold.js";
import { useSheetDrag } from "../hooks/useSheetDrag.js";
import { CALENDAR_URL } from "../links.js";
import { clockLabel } from "../time.js";
import { useConcertDay } from "../hooks/useConcerts.js";
import { closeConcert, openConcert, switchTo } from "../hooks/useRoute.js";
import { useFavoriteItems } from "../favorites.js";
import { unbroken } from "../text.js";

// Age limits arrive one by one; each row listens for its own, so one arriving
// re-renders one row, not the list.
function useAge(concert) {
  useEffect(() => requestAge(concert), [concert]);
  return useSyncExternalStore(subscribeAges, () => concertAge(concert));
}

// Built once: formatting dates is the costly part of drawing a list.
const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const DAY = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" });
const FULL_DATE = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
});
// Midday, so the date never shifts across a timezone boundary when shown.
const dateOf = ({ date }) => new Date(`${date}T12:00:00`);

// The phone's own calendar sheet.
async function addNatively(concert) {
  if (!(await addToCalendar(concert)))
    showToast("Couldn’t open your calendar. Allow calendar access for WXPN in Settings.");
}

// Add to calendar: the system sheet in the phone apps; in a browser, a
// choice of calendar file or Google Calendar, in a menu from the button.
function AddToCalendar({ concert, className }) {
  const menuId = `cal-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const drag = useSheetDrag();
  const menuRef = useRef(null);
  useEffect(() => {
    const resize = () => {
      if (menuRef.current) fitCalendarMenu(menuRef.current);
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const words = "Add to calendar";
  if (calendarIsNative()) {
    return (
      <button className={className} onClick={() => addNatively(concert)}>
        {words}
      </button>
    );
  }
  const close = () => document.getElementById(menuId)?.hidePopover();
  return (
    <>
      <button className={className} popoverTarget={menuId} style={{ anchorName: `--${menuId}` }}>
        {words}
      </button>
      <div
        id={menuId}
        ref={(el) => {
          menuRef.current = el;
          return drag(el);
        }}
        onToggle={(e) => {
          if (e.newState === "open") fitCalendarMenu(e.currentTarget);
          focusFirstItem(e);
        }}
        onBlur={closeOnMenuBlur}
        className="popover-menu"
        data-hangs="right"
        popover="auto"
        role="dialog"
        aria-label={`Add ${concert.artist} to your calendar`}
        style={{ positionAnchor: `--${menuId}` }}
      >
        <MenuHead title="Add to calendar" line={concert.artist} />
        <CalendarFileItems concert={concert} close={close} />
      </div>
    </>
  );
}

// The ways into a calendar in a browser: a file for Apple Calendar or
// Outlook, or Google Calendar's own page.
function CalendarFileItems({ concert, close }) {
  return (
    <>
      <button
        onClick={() => {
          close();
          downloadIcs([concert]);
        }}
      >
        <Icon name="calendar" size={22} />
        Apple Calendar or Outlook
      </button>
      <a href={googleCalendarUrl(concert)} target="_blank" rel="noreferrer" onClick={close}>
        <Icon name="calendar" size={22} />
        Google Calendar
      </a>
    </>
  );
}

// What sharing a concert sends: who, when and where, and its page on
// xpn.org (its tickets, or the calendar, when it has none).
const shareArgs = (c) => [
  c.artist,
  [`${c.artist}, ${FULL_DATE.format(dateOf(c))}`, c.venue].filter(Boolean).join(" · "),
  c.pageUrl || c.ticketUrl || CALENDAR_URL,
];

// Where, and who may come: the venue, its town (or a region other than the
// Philadelphia area) and the age limit, as one plain muted line. A part that
// doesn't fit goes whole to the next line, and its dot is cut off there
// (styles/concerts.css), so no line starts or ends with one.
const whereOf = (c, age) => {
  const parts = [c.venue, concertPlace(c), age && unbroken(age)].filter(Boolean);
  if (!parts.length) return null;
  return (
    <span className="concert-where">
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 && <span className="concert-dot"> · </span>}
          {part}
        </span>
      ))}
    </span>
  );
};

// The acts supporting the headliner, as a line under it: "with Ioanna Gika,
// Wayne Faler".
function Support({ acts }) {
  if (!acts.length) return null;
  return (
    <span className="concert-support">
      <span className="concert-with">with </span>
      {acts.join(", ")}
    </span>
  );
}

// WXPN Welcomes and Free at Noon, the station's own shows.
function Flags({ concert: c }) {
  if (!c.xpnWelcomes && !c.freeAtNoon) return null;
  return (
    <span className="concert-flags">
      {c.xpnWelcomes && (
        <span className="concert-welcomes">
          <Icon name="star" size={12} />
          WXPN Welcomes
        </span>
      )}
      {c.freeAtNoon && <span>Free at Noon</span>}
    </span>
  );
}

// A concert's sheet: its photo, who, when (and the way to put it in a calendar)
// and where, then Tickets with Save and Share beside it. Escape, Back, a tap outside and a pull down
// close it, as they close a show's.
function ConcertSheet({ concert: c, bill, age, onClose }) {
  const [photo, setPhoto] = useState(Boolean(c.image));
  const where = whereOf({ ...c, venue: "" }, age);
  return createPortal(
    <Modal title={bill.headliner || c.artist} onClose={onClose} className="concert-sheet" routed>
      <div className="detail-body concert-sheet-body">
        {photo && (
          <img className="concert-photo" src={c.image} alt="" onError={() => setPhoto(false)} />
        )}
        <Flags concert={c} />
        <Support acts={bill.support} />
        <div className="concert-fact">
          <div>
            <p className="concert-fact-name">{FULL_DATE.format(dateOf(c))}</p>
            <p className="concert-meta">
              {c.time ? clockLabel(c.time) : "Times are on the venue’s listing"}
            </p>
          </div>
          <AddToCalendar concert={c} className="text-button concert-calendar" />
        </div>
        {c.venue && (
          <div className="concert-fact">
            <div>
              <p className="concert-fact-name">{c.venue}</p>
              {where && <p className="concert-meta">{where}</p>}
            </div>
          </div>
        )}
        <div className="concert-sheet-actions">
          {c.ticketUrl && (
            <a className="primary-button" href={c.ticketUrl} target="_blank" rel="noreferrer">
              Tickets
            </a>
          )}
          <SaveButton
            type="concerts"
            item={c}
            name={`${c.artist} concert`}
            className="icon-button"
          />
          <button
            className="icon-button"
            aria-label={`Share ${c.artist}`}
            onClick={() => share(...shareArgs(c))}
          >
            <Icon name="shareAlt" size={20} />
          </button>
        </div>
      </div>
    </Modal>,
    document.body,
  );
}

// The concert an address names (#/<screen>/concert/<id>), so Back closes
// it and a link opens it: one sheet, drawn by App over whichever screen
// opened it, from the calendar or (gone from there) Favorites. `result` is the
// calendar as read so far (hooks/useConcerts.js).
export function RoutedConcertSheet({ concertId, result }) {
  const saved = useFavoriteItems("concerts");
  const same = (x) => x.id === concertId;
  const c = result.concerts.find(same) || saved.find(same);
  return c ? (
    <OpenConcert key={c.id} concert={c} />
  ) : (
    <MissingConcert key={concertId} result={result} />
  );
}

// A link to a concert that isn't in the list: still being read, couldn't be, or
// gone. A list kept from an earlier visit is read again first, as the concert
// may be newer than it.
function MissingConcert({ result }) {
  const { source, more, partial, stale, refresh, retry } = result;
  const [checking, setChecking] = useState(source === "live" && !more);
  const check = useEffectEvent(() => refresh().finally(() => setChecking(false)));
  useEffect(() => {
    if (checking) check();
  }, [checking]);
  const loading = checking || source === "loading" || more;
  const failed = !loading && (source !== "live" || partial || stale);
  return createPortal(
    <Modal title="Concert" onClose={closeConcert} className="concert-sheet" routed>
      <div className="detail-body concert-sheet-body">
        <p role="status">
          {loading
            ? "Loading this concert…"
            : failed
              ? "This concert couldn’t be loaded."
              : "This event is no longer listed."}
        </p>
        {!loading && (
          <div className="concert-sheet-actions">
            {failed && (
              <button
                className="primary-button"
                onClick={() => (stale ? setChecking(true) : retry())}
              >
                Try again
              </button>
            )}
            <button className="secondary-button" onClick={() => switchTo("concerts")}>
              See all concerts
            </button>
          </div>
        )}
      </div>
    </Modal>,
    document.body,
  );
}
function OpenConcert({ concert: c }) {
  const age = useAge(c);
  return <ConcertSheet concert={c} bill={splitBill(c.artist)} age={age} onClose={closeConcert} />;
}

// A concert in a list: the station's own shows credited over the
// headliner, the acts supporting it, then where and who may come. The row
// opens its sheet; press and hold opens its menu; the heart, at its end,
// saves it.
export function ConcertRow({ concert: c }) {
  const age = useAge(c);
  const bill = splitBill(c.artist);
  const where = whereOf(c, age);
  const when = FULL_DATE.format(dateOf(c));
  const hold = holdable(() =>
    openHoldMenu({
      label: `${c.artist}, ${when}`,
      render: (close) => (
        <>
          <MenuHead title={c.artist} line={[when, c.venue].filter(Boolean).join(" · ")} />
          <MenuSave type="concerts" item={c} name={`${c.artist} concert`} close={close} />
          {c.ticketUrl && (
            <a href={c.ticketUrl} target="_blank" rel="noreferrer" onClick={close}>
              Tickets
            </a>
          )}
          {calendarIsNative() ? (
            <MenuItem
              icon="calendar"
              onClick={() => {
                close();
                addNatively(c);
              }}
            >
              Add to calendar
            </MenuItem>
          ) : (
            <CalendarFileItems concert={c} close={close} />
          )}
          <MenuItem icon="shareAlt" onClick={shareFrom(close, ...shareArgs(c))}>
            Share concert
          </MenuItem>
        </>
      ),
    }),
  );
  return (
    <div className="concert-row">
      <button
        ref={hold}
        className="concert-open"
        aria-haspopup="dialog"
        onClick={() => openConcert(c.id)}
      >
        <Flags concert={c} />
        <strong>{bill.headliner || c.artist}</strong>
        <Support acts={bill.support} />
        {where && <span className="concert-meta">{where}</span>}
        <span className="sr-only">, {when}</span>
      </button>
      <SaveButton type="concerts" item={c} name={`${c.artist} concert`} />
    </div>
  );
}

// Concerts by day, each day under its date, as the schedule's are: the weekday (or
// "Today"), then the date. Eastern dates, as the calendar's are.
export function ConcertList({ concerts }) {
  const today = useConcertDay();
  // Favorites and Concerts both draw a list, and both stay in the page:
  // each list's headings get ids of their own.
  const list = useId();
  const days = [];
  for (const c of concerts) {
    let day = days[days.length - 1];
    if (day?.date !== c.date) days.push((day = { date: c.date, concerts: [] }));
    day.concerts.push(c);
  }
  return days.map((day) => {
    const date = dateOf(day);
    const isToday = day.date === today;
    return (
      <section key={day.date} className="concert-day" aria-labelledby={`${list}-${day.date}`}>
        <h2 id={`${list}-${day.date}`} className="day-date">
          {isToday ? "Today" : WEEKDAY.format(date)}{" "}
          <span>{isToday ? FULL_DATE.format(date) : DAY.format(date)}</span>
        </h2>
        <div className="concert-rows">
          {day.concerts.map((c) => (
            <ConcertRow key={c.id} concert={c} />
          ))}
        </div>
      </section>
    );
  });
}
