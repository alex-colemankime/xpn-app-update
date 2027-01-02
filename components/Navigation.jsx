import { useRef, useState } from "react";
import { Icon, Segmented } from "../ui.jsx";
import { StationLogo } from "./StationLogo.jsx";
import { DONATE_URL, trackDonate } from "../links.js";
import { useFeatures } from "../features.js";
import { tap } from "../haptics.js";
import { slideLens, useTabLens } from "../hooks/useTabLens.js";
import { switchTo } from "../hooks/useRoute.js";

// The app's screens, in navigation order. Stories (Discover), Videos and
// Concerts only have tabs when the build sets them up (config.js) and the
// station hasn't switched them off: features.js accounts for both.
const NAV = [
  { id: "listen", label: "Listen live", short: "Listen", icon: "tabListen" },
  { id: "shows", label: "Shows", short: "Shows", icon: "tabShows" },
  { id: "stories", label: "Discover", short: "Discover", icon: "tabDiscover" },
  { id: "videos", label: "Videos", short: "Videos", icon: "tabVideos" },
  { id: "concerts", label: "Concerts", short: "Concerts", icon: "tabConcerts" },
  // Last: what the listener keeps, from all of the above.
  { id: "favorites", label: "Favorites", short: "Favorites", icon: "tabFavorites" },
];
export const TITLES = {
  ...Object.fromEntries(NAV.map((n) => [n.id, n.label])),
  settings: "Settings",
};

// The screens with a tab right now. Stories and Videos share one, Discover,
// which opens the one last shown.
function useNav(screen) {
  const features = useFeatures();
  const [half, setHalf] = useState("stories");
  if (half !== screen && (screen === "stories" || screen === "videos")) setHalf(screen);
  const nav = NAV.filter((n) => features[n.id] !== false);
  if (!features.stories || !features.videos) return nav;
  return nav
    .filter((n) => n.id !== "videos")
    .map((n) => (n.id === "stories" ? { ...n, id: half } : n));
}

// The title of a screen that shares the Discover tab, and the tab's two views.
export function DiscoverHeading({ screen }) {
  const features = useFeatures();
  if (!features.stories || !features.videos) return <h1>{TITLES[screen]}</h1>;
  return (
    <>
      <h1>Discover</h1>
      <Segmented
        label="Discover view"
        value={screen}
        onChange={(next) => {
          tap("selection");
          switchTo(next);
        }}
        options={[
          { value: "stories", label: "Read" },
          { value: "videos", label: "Watch" },
        ]}
      />
    </>
  );
}

// Props for a control that opens a screen: marked current while it is shown.
const opens = (id, screen, navigate) => ({
  "aria-current": screen === id ? "page" : undefined,
  onClick: () => navigate(id),
});

// The logo, the screens, Settings and Donate: on laptops a sidebar, on tablets
// and phones on their side a slim rail (styles/layout.css).
export function Sidebar({ screen, navigate }) {
  const nav = useNav(screen);
  return (
    <aside className="app-sidebar">
      <button className="brand" onClick={() => navigate("listen")}>
        <span className="sr-only">WXPN home</span>
        <StationLogo />
      </button>
      <nav aria-label="Main navigation">
        {nav.map((n) => (
          <button
            key={n.label}
            className={`nav-button ${screen === n.id ? "active" : ""}`}
            {...opens(n.id, screen, navigate)}
          >
            <Icon name={n.icon} />
            <span>{n.short}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button className="settings-button" {...opens("settings", screen, navigate)}>
          <Icon name="settings" />
          <span>Settings</span>
        </button>
        <a
          className="sidebar-donate"
          href={DONATE_URL}
          target="_blank"
          rel="noreferrer"
          aria-label="Donate to WXPN on xpn.org"
          onClick={() => trackDonate("sidebar")}
        >
          Donate
        </a>
      </div>
    </aside>
  );
}

// Phones: the logo, Donate and Settings across the top. The Settings
// key opens Settings, and closes it again.
export function TopBar({ screen, navigate, toggleSettings }) {
  return (
    <header className="topbar">
      <button className="mobile-brand" onClick={() => navigate("listen")} aria-label="WXPN home">
        <StationLogo />
      </button>
      <div className="topbar-actions">
        {/* Giving happens on xpn.org, in the browser (App Review 3.2.2). */}
        <a
          className="topbar-donate"
          href={DONATE_URL}
          target="_blank"
          rel="noreferrer"
          aria-label="Donate to WXPN on xpn.org"
          onClick={() => trackDonate("header")}
        >
          <span>Donate</span>
        </a>
        <button
          className="mobile-settings icon-button"
          aria-label={screen === "settings" ? "Close settings" : "Settings"}
          aria-current={screen === "settings" ? "page" : undefined}
          onClick={toggleSettings}
        >
          <Icon name={screen === "settings" ? "close" : "settings"} />
        </button>
      </div>
    </header>
  );
}

// Upright phones: the screens as tabs along the bottom.
export function TabBar({ screen, navigate }) {
  const nav = useNav(screen);
  const ref = useRef(null);
  const at = nav.findIndex((n) => n.id === screen);
  useTabLens(ref);
  return (
    <nav
      className="mobile-nav"
      aria-label="Main navigation"
      ref={ref}
      style={{ "--tabs": nav.length }}
    >
      {nav.map((n, i) => {
        const tab = opens(n.id, screen, navigate);
        return (
          <button
            key={n.label}
            className={screen === n.id ? "active" : ""}
            {...tab}
            onClick={(e) => {
              slideLens(ref.current, at, i);
              tab.onClick(e);
            }}
          >
            <Icon name={n.icon} size={25} />
            <span>{n.short}</span>
          </button>
        );
      })}
      <span className="tab-lens" aria-hidden="true" />
    </nav>
  );
}
