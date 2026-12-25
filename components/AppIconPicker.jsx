import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { APP_ICONS, iconSvg } from "../app-icons.js";
import {
  chooseIcon,
  giveMemberCode,
  iconStore,
  memberCodesSet,
  memberStore,
  readIcon,
} from "../icon-choice.js";
import { memberCodes } from "../remote-config.js";
import { useLocalStore } from "../storage.js";
import { showToast } from "../toast.js";

const PICTURES = Object.fromEntries(
  APP_ICONS.map((icon) => [icon.id, `data:image/svg+xml,${encodeURIComponent(iconSvg(icon))}`]),
);
const NOTES = {
  android: "Your home screen changes once you leave the app with nothing playing.",
  web: "In the phone apps, this changes the icon on the home screen.",
};

const choose = (id) =>
  chooseIcon(id).catch(() => showToast("The icon couldn’t be changed. Try again."));

// The members' icon, for a listener who hasn't opened it yet.
function MemberCode({ onOpen }) {
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  const field = useRef(null);
  useEffect(() => field.current.focus(), []);
  const submit = async (event) => {
    event.preventDefault();
    if (await giveMemberCode(code).catch(() => false)) return onOpen();
    setWrong(true);
    field.current?.focus();
  };
  return (
    <form className="member-code" onSubmit={submit}>
      <label className="data-note" htmlFor="member-code" id="member-code-note">
        The gold record is a thank-you to WXPN’s members. Enter your member code to use it.
      </label>
      <div>
        <input
          id="member-code"
          ref={field}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setWrong(false);
          }}
          placeholder="Member code"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-invalid={wrong}
          aria-describedby="member-code-wrong"
        />
        <button className="secondary-button" disabled={!code.trim()}>
          Unlock
        </button>
      </div>
      <p className="data-note" id="member-code-wrong" role="status">
        {wrong && "That code isn’t right. Check it and try again."}
      </p>
    </form>
  );
}

// Settings › Appearance: the app's icon, in the color a listener likes.
export function AppIconPicker() {
  const chosen = useLocalStore(iconStore);
  const member = useLocalStore(memberStore);
  const codes = useLocalStore(memberCodes);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    readIcon().catch(() => {}); // a build without the plugin: the app's own
  }, []);
  // The members' one while there is a code to give, or once it's opened.
  const icons = APP_ICONS.filter((icon) => !icon.members || member || memberCodesSet(codes));
  const note = NOTES[Capacitor.getPlatform()];
  return (
    <div className="icon-picker">
      <h3 id="icon-picker-title">App icon</h3>
      <div className="icon-choices" role="group" aria-labelledby="icon-picker-title">
        {icons.map((icon) => {
          const locked = icon.members && !member;
          return (
            <button
              key={icon.id}
              aria-pressed={chosen === icon.id}
              aria-expanded={locked ? asking : undefined}
              onClick={() => {
                setAsking(locked && !asking);
                if (!locked) choose(icon.id);
              }}
            >
              <img src={PICTURES[icon.id]} alt="" width="60" height="60" />
              <span>{icon.name}</span>
            </button>
          );
        })}
      </div>
      {asking && !member && (
        <MemberCode
          onOpen={() => {
            setAsking(false);
            choose("gold");
            showToast("Thank you for being a member.");
          }}
        />
      )}
      {note && <p className="data-note">{note}</p>}
    </div>
  );
}
