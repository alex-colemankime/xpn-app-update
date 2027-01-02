// Saving to Favorites: the heart, and what follows a tap on it.
import { useState } from "react";
import { Icon } from "../ui.jsx";
import { showToast } from "../toast.js";
import { tap } from "../haptics.js";
import {
  askForSaved,
  getFavorite,
  restoreFavorite,
  songId,
  toggleFavorite,
  useIsFavorite,
} from "../favorites.js";
import { readJson, writeJson } from "../storage.js";
import { SHOWS } from "../catalog.js";
import { useArtTint } from "../art-tint.js";
import { useNearScreen } from "../hooks/useNearScreen.js";
import { openScreen } from "../hooks/useRoute.js";

// The artwork a saved heart takes its color from, and a precomputed tint
// when the item is one of the station's shows. A show's segment in the
// playlist (a World Cafe session hour) takes the show's color: its photo is
// often black and white, which would leave the heart uncolored.
// A story's photo can't be read for one (xpn.org shares it with the page, not
// its scripts), so its heart is in ink.
const INK = { light: "var(--text)", dark: "var(--text)" };
function tintSource(type, item) {
  if (type === "stories") return { art: null, preset: INK };
  const show =
    type === "shows"
      ? SHOWS[item.id]
      : type === "episodes"
        ? SHOWS[item.show]
        : type === "songs"
          ? SHOWS[item.show] // a show's own segment in the playlist
          : null;
  const art =
    type === "concerts" ? null : type === "songs" && show ? show.img : item.img || item.poster;
  return { art, preset: show?.tint || null };
}

// The color a saved item's heart takes, from its artwork (null: none, so
// the accent). `on` false asks for nothing yet.
function useHeartTint(type, item, on = true) {
  const { art, preset } = tintSource(type, item || {});
  return useArtTint(on ? art : null, on ? preset : null);
}
const tintVars = (tint) =>
  tint ? { "--tint-light": tint.light, "--tint-dark": tint.dark } : undefined;

// The first thing ever saved: say where it went. (Following a show offers
// reminders in place, so no hint on top of that.)
const HINT_KEY = "xpn.hint.saved";
function announceSave(type) {
  if (type === "shows" || readJson(HINT_KEY, false)) return;
  writeJson(HINT_KEY, true);
  showToast(
    { title: "Saved to Favorites", text: `Your ${type} are kept there.` },
    {
      label: "View",
      onClick: () => {
        askForSaved(type);
        openScreen("favorites");
      },
    },
  );
}

// Removing from Favorites takes the row, and the focused heart, away with
// it: focus moves to the next saved item's heart (or the one before), and
// with none left, to the toast's Undo.
function keepFocus(button) {
  if (document.activeElement !== button) return;
  const scope = button.closest(".tab-pane") || document;
  const hearts = [...scope.querySelectorAll("button.saved")];
  const i = hearts.indexOf(button);
  requestAnimationFrame(() => {
    if (button.isConnected) return;
    const near = [...hearts.slice(i + 1), ...hearts.slice(0, i).reverse()];
    (near.find((b) => b.isConnected) || document.querySelector(".toast-action"))?.focus();
  });
}

// A heart toggle for any saveable item: a song, show, episode, concert or
// video. Once saved, the heart takes a color from the item's artwork.
export function SaveButton({
  type,
  item,
  name,
  verb = "Save",
  className = "icon-button",
  children,
  onToggle,
}) {
  const saved = useIsFavorite(type, item);
  // Its color is read from the artwork only once the heart is near the
  // screen, so a long list of saved songs doesn't fetch every cover at once.
  const [nearRef, near] = useNearScreen();
  const tint = useHeartTint(type, item, saved && near);
  // Pops only on the tap that saves, not on every render of a saved item.
  const [pop, setPop] = useState(false);
  const childLabel = typeof children === "function" ? children(saved) : children;
  return (
    <button
      ref={nearRef}
      className={`${className} ${saved ? "saved" : ""}`}
      // A heart alone keeps one name and says on/off with aria-pressed; a
      // button with words ("Following") keeps its visible name and also
      // identifies the show, so several follow controls are distinguishable.
      aria-pressed={children && type !== "shows" ? undefined : saved}
      aria-label={
        children
          ? type === "shows" && typeof childLabel === "string"
            ? `${childLabel} ${name || item.name}`
            : undefined
          : `${verb} ${name}`
      }
      data-pop={pop || undefined}
      data-tinted={tint ? "" : undefined}
      style={tintVars(tint)}
      onAnimationEnd={() => setPop(false)}
      onClick={(event) => {
        tap();
        if (saved) keepFocus(event.currentTarget);
        const before = saved ? getFavorite(type, item) : null;
        const done = toggleFavorite(type, item);
        onToggle?.(done !== saved); // what it is now
        if (!done) return; // No room: a toast has said so.
        if (saved) {
          // Removing is one tap, so it can be taken back: a small pill with
          // Undo, gone in a moment.
          showToast(type === "shows" ? "Unfollowed" : "Removed from Favorites", {
            label: "Undo",
            onClick: () => restoreFavorite(type, before),
          });
        } else {
          setPop(true);
          announceSave(type);
        }
      }}
    >
      <Icon name={saved ? "heartF" : "heart"} size={children ? 18 : 20} />
      {childLabel}
    </button>
  );
}

export const SaveSong = ({ track, className }) => (
  <SaveButton
    type="songs"
    item={{ ...track, id: songId(track) }}
    name={track.title}
    className={className}
  />
);

// Saves a song without its button (a double tap on Listen's artwork): saves
// it, or leaves it saved, as photo apps' double tap only ever likes. Gives back
// whether it is saved (there may be no room for it).
export function heartSong(track) {
  const item = { ...track, id: songId(track) };
  tap();
  if (getFavorite("songs", item)) return true;
  const saved = toggleFavorite("songs", item);
  if (saved) announceSave("songs");
  return saved;
}

// The heart that blooms over whatever a double tap just saved, in the
// color that item's own heart takes, outlined in white so it shows on any
// artwork. Each bloom has its own key, so a second double tap plays it again.
export function HeartBloom({ type, item, bloom, onEnd, size = 88 }) {
  const tint = useHeartTint(type, item);
  if (!bloom) return null;
  return (
    <span
      key={bloom}
      className="art-heart"
      data-tinted={tint ? "" : undefined}
      style={tintVars(tint)}
      aria-hidden="true"
      onAnimationEnd={onEnd}
    >
      <Icon name="heartF" size={size} />
    </span>
  );
}
