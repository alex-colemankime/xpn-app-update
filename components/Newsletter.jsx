import { Capacitor } from "@capacitor/core";
import { Icon, PromptLink } from "../ui.jsx";
import { ENEWS_URL, TOP_STORIES_URL, openPage } from "../links.js";

// WXPN's weekly e-news. Signing up happens on xpn.org's own form (it is
// protected against spam there). The native browser sheet keeps the listener
// inside the app and preserves that form and its consent requirements.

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

// Settings: what the newsletter is, and the way in.
export function NewsletterPanel() {
  return (
    <section className="settings-panel newsletter-panel">
      <h2>Newsletter</h2>
      <p className="data-note">
        WXPN’s free weekly email: music news, concerts and events, and special announcements.
      </p>
      <a
        className="secondary-button newsletter-button"
        href={ENEWS_URL}
        onClick={openSignup}
        target="_blank"
        rel="noreferrer"
      >
        <Icon name="mail" size={18} />
        Sign up for the e-news
      </a>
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
export const NewsletterPrompt = () => (
  <PromptLink
    href={ENEWS_URL}
    onClick={openSignup}
    title="Get concert news by email"
    note="Sign up for WXPN’s free weekly e-news"
  />
);
