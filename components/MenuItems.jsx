// The parts every menu is made of (a song's, a show's, a concert's, a
// video's): what it is about, then its choices.
import { Art, Icon, share } from "../ui.jsx";
import { SaveButton } from "./SaveButton.jsx";

// What a menu is about, over its choices: artwork (if any), a title and a
// muted line.
export function MenuHead({ art, title, line }) {
  return (
    <div className="popover-menu-head">
      {art && <Art src={art} alt="" />}
      <span>
        <strong>{title}</strong>
        {line && <small>{line}</small>}
      </span>
    </div>
  );
}

// Save (or un-save) as a choice in a menu, the words saying which.
export function MenuSave({ type, item, name, close }) {
  const follow = type === "shows";
  return (
    <SaveButton type={type} item={item} name={name} className="menu-save" onToggle={close}>
      {(saved) =>
        saved
          ? follow
            ? "Unfollow"
            : "Remove from Favorites"
          : follow
            ? "Follow show"
            : "Save to Favorites"
      }
    </SaveButton>
  );
}

// A plain choice in a menu: its icon, then words, as in an iPhone's own menus.
export function MenuItem({ icon, children, onClick }) {
  return (
    <button onClick={onClick}>
      {icon && <Icon name={icon} size={22} />}
      {children}
    </button>
  );
}

// Shares something from a menu, closing the menu first.
export const shareFrom =
  (close, ...what) =>
  async () => {
    close();
    await share(...what);
  };
