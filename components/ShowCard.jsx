// A show's card, and the menu a press and hold on a show opens.
import { unbrokenNames } from "../text.js";
import { Art } from "../ui.jsx";
import { holdable, openHoldMenu } from "../hold.js";
import { MenuHead, MenuItem, MenuSave, shareFrom } from "./MenuItems.jsx";

// A show's press-and-hold menu: open it, follow it, share it.
export const showHold = (show, onOpen) =>
  holdable(() =>
    openHoldMenu({
      label: show.name,
      render: (close) => (
        <>
          <MenuHead art={show.img} title={show.name} line={show.host} />
          <MenuItem
            icon="tabShows"
            onClick={() => {
              close();
              onOpen(show.id);
            }}
          >
            View show
          </MenuItem>
          <MenuSave type="shows" item={show} name={show.name} close={close} />
          {show.page && (
            <MenuItem
              icon="shareAlt"
              onClick={shareFrom(close, show.name, `${show.name} on WXPN`, show.page)}
            >
              Share show
            </MenuItem>
          )}
        </>
      ),
    }),
  );

// A show's artwork, name and host as one button (so only words that may sit
// in a button: no headings or paragraphs inside it).
export function ShowCard({ show, onOpen }) {
  return (
    <button ref={showHold(show, onOpen)} className="show-card" onClick={() => onOpen(show.id)}>
      <span className="show-cover">
        <Art src={show.img} alt="" loading="lazy" />
      </span>
      <strong className="show-card-name">{show.name}</strong>
      <small className="show-card-when">{unbrokenNames(show.host) || show.times?.[0]}</small>
    </button>
  );
}
