import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Art, Icon, Modal, nameList } from "../ui.jsx";
import { SHOWS, SHOW_DIRECTORY } from "../catalog.js";
import { STATION_ART } from "../assets.js";
import { toggleFavorite, useFavoriteItems, useIsFavorite } from "../favorites.js";
import { enableReminders } from "../hooks/useShowReminders.js";
import { notificationsAreNative } from "../notifications.js";
import { tap } from "../haptics.js";

// The featured shows with a place on the FM schedule, so each one can also
// be reminded about.
const PICKS = SHOW_DIRECTORY.filter((show) => show.schedule?.length).slice(0, 6);

function FollowCard({ show }) {
  const followed = useIsFavorite("shows", show);
  return (
    <button
      className={`welcome-show ${followed ? "followed" : ""}`}
      aria-pressed={followed}
      onClick={() => {
        tap();
        toggleFavorite("shows", show);
      }}
    >
      <Art src={show.img} alt="" />
      <span className="welcome-show-text">
        <strong>{show.name}</strong>
        <small>{show.times[0]}</small>
      </span>
      <span className="welcome-check" aria-hidden="true">
        <Icon name={followed ? "check" : "plus"} size={16} />
      </span>
    </button>
  );
}

// What a reminder will look like: the benefit, shown rather than described.
function ReminderPreview({ show }) {
  const live = SHOWS[show.id] || show;
  return (
    <figure className="reminder-preview" aria-label="Example reminder">
      <img src={STATION_ART} alt="" />
      <figcaption>
        <span className="reminder-preview-top">
          <strong>WXPN</strong>
          <small>now</small>
        </span>
        <strong>{live.name} starts in 5 minutes</strong>
        <span>{live.host ? `${live.host} on WXPN 88.5` : "On WXPN 88.5"}. Tap to listen.</span>
      </figcaption>
    </figure>
  );
}

// First launch only: follow a few shows, then turn on reminders for them (a
// step passed over when none is followed). No step sends the listener out of
// the app. Closing it any way counts as done; it never comes back.
export function Welcome({ onDone, onListen }) {
  const followed = useFavoriteItems("shows");
  const [reminding, setReminding] = useState(false);
  const heading = useRef(null);
  const next = () => {
    if (!followed.length) {
      onListen(); // "Start listening": it does
      return;
    }
    flushSync(() => setReminding(true));
    // The button just pressed is gone, so focus moves to the new step's
    // heading rather than fall back to the page.
    heading.current?.focus();
  };

  // Turning reminders on waits for the phone's permission prompt; the button
  // holds still meanwhile so a second tap can't ask twice.
  const [asking, setAsking] = useState(false);
  const turnOn = async () => {
    setAsking(true);
    // Whatever the answer (or a failure to ask), the welcome is over.
    await enableReminders({ quiet: true }).catch(() => {});
    onDone();
  };

  return (
    <Modal title="Welcome to WXPN" onClose={onDone} className="card-dialog">
      <div className="detail-body with-actions welcome">
        {!reminding ? (
          <>
            <h3>Follow shows</h3>
            <p className="welcome-lede">
              Shows you follow go in Favorites, and the app can remind you when they start.
            </p>
            <div className="welcome-grid">
              {PICKS.map((show) => (
                <FollowCard key={show.id} show={show} />
              ))}
            </div>
            <div className="sheet-actions">
              <button className={followed.length ? "primary-button" : "text-button"} onClick={next}>
                {followed.length ? "Next" : "Start listening"}
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 ref={heading} tabIndex={-1}>
              Turn on show reminders
            </h3>
            <p className="welcome-lede">
              Get a reminder 5 minutes before {nameList(followed.map((s) => s.name))}{" "}
              {followed.length === 1 ? "starts" : "start"}.
              {notificationsAreNative() && " Your phone will ask to allow notifications."}
            </p>
            <ReminderPreview show={followed[0]} />
            {!notificationsAreNative() && (
              <p className="data-note">In a browser, reminders appear while WXPN is open.</p>
            )}
            <div className="sheet-actions">
              <button className="text-button" onClick={onDone}>
                Not now
              </button>
              <button className="primary-button" onClick={turnOn} disabled={asking}>
                Turn on reminders
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
