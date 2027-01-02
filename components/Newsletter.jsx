import { useId, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Icon, PromptLink } from "../ui.jsx";
import { ENEWS_URL, TOP_STORIES_URL, openPage } from "../links.js";
import { ENEWS_IN_APP, enewsStore, signUpForEnews, validEmail } from "../enews.js";
import { useLocalStore } from "../storage.js";
import { useOffline } from "../hooks/useOffline.js";

// WXPN's weekly e-news. With the station's sign-up service set up (enews.js,
// services/enews-signup, which guards the list against spam), a listener signs
// up right here: one field, which the phone's keyboard can fill with their
// address, and one key. Without it, xpn.org's own form opens, as before, in
// the native browser sheet, which keeps the listener inside the app and keeps
// that form and its consent requirements.

function openSignup(event) {
  if (
    !Capacitor.isNativePlatform() ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  event.preventDefault();
  openPage(event.currentTarget.href);
}

// The address and the key, then what became of it. `autoFocus` when the
// listener has just asked for it (the concert listings' row).
export function EnewsForm({ source, autoFocus = false }) {
  const signedUp = useLocalStore(enewsStore);
  const offline = useOffline();
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle, sending, invalid, failed
  const input = useRef(null);
  const id = useId();
  if (signedUp) {
    return (
      <p className="enews-done" role="status">
        <Icon name="check" size={18} />
        You’re signed up for the e-news. Look for it in your inbox each week.
      </p>
    );
  }
  const submit = async (e) => {
    e.preventDefault();
    if (state === "sending") return;
    if (!validEmail(email)) {
      setState("invalid");
      input.current?.focus();
      return;
    }
    setState("sending");
    try {
      await signUpForEnews(email, source);
      // The store now says signed up, and the line above takes the form's place.
    } catch {
      setState("failed");
    }
  };
  const problem =
    state === "invalid"
      ? "That email address doesn’t look right."
      : state === "failed"
        ? offline
          ? "You’re offline. Try again once you’re back online."
          : "That didn’t go through."
        : "";
  return (
    <form className="enews-form" onSubmit={submit} noValidate>
      <label className="sr-only" htmlFor={id}>
        Email address
      </label>
      <div className="enews-field">
        <Icon name="mail" size={18} />
        <input
          id={id}
          ref={input}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="Your email address"
          value={email}
          autoFocus={autoFocus}
          aria-invalid={state === "invalid" || undefined}
          aria-describedby={`${id}-note`}
          onChange={(e) => {
            setEmail(e.target.value);
            if (state === "invalid" || state === "failed") setState("idle");
          }}
        />
        <button className="enews-submit" type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Signing up…" : "Sign up"}
        </button>
      </div>
      <p className="enews-note" id={`${id}-note`} role={problem ? "alert" : undefined}>
        {problem ? (
          <>
            {problem}{" "}
            {state === "failed" && (
              <a href={ENEWS_URL} onClick={openSignup} target="_blank" rel="noreferrer">
                Sign up on xpn.org instead
              </a>
            )}
          </>
        ) : (
          "By signing up you agree to get email from WXPN. Unsubscribe anytime."
        )}
      </p>
    </form>
  );
}

// Settings: what the newsletter is, and the way in.
export function NewsletterPanel() {
  return (
    <section className="settings-panel newsletter-panel">
      <h2>Newsletter</h2>
      <p className="data-note">
        WXPN’s free weekly e-news: music news, concerts and events, and special announcements.
      </p>
      {ENEWS_IN_APP ? (
        <EnewsForm source="app-settings" />
      ) : (
        <a
          className="secondary-button newsletter-button"
          href={ENEWS_URL}
          onClick={openSignup}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="mail" size={18} />
          Sign up for the e-news
          <Icon name="out" size={16} />
        </a>
      )}
      <a
        className="text-button newsletter-offer"
        href={TOP_STORIES_URL}
        onClick={openSignup}
        target="_blank"
        rel="noreferrer"
      >
        Or sign up for Top Stories and get a free Spotify playlist
      </a>
    </section>
  );
}

// At the end of the concert listings: concert news by email, from the e-news.
// In the app, the row opens the form where it stands.
export function NewsletterPrompt() {
  const signedUp = useLocalStore(enewsStore);
  const [open, setOpen] = useState(false);
  if (!ENEWS_IN_APP) {
    return (
      <PromptLink
        href={ENEWS_URL}
        onClick={openSignup}
        title="Get concert news by email"
        note="Sign up for WXPN’s free weekly e-news"
      />
    );
  }
  if (signedUp && !open) return null;
  return (
    <div className="prompt-row prompt-link enews-prompt" data-open={open || undefined}>
      {open ? (
        <div className="enews-prompt-body">
          <strong>Concert news by email</strong>
          <EnewsForm source="app-concerts" autoFocus />
        </div>
      ) : (
        <button className="enews-prompt-open" onClick={() => setOpen(true)} aria-expanded="false">
          <span>
            <strong>Get concert news by email</strong>
            <small>WXPN’s free weekly e-news, signed up for right here</small>
          </span>
          <Icon name="chevD" size={18} />
        </button>
      )}
    </div>
  );
}
