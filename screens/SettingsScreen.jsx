import { Capacitor } from "@capacitor/core";
import { Icon, Segmented, Switch, VolumeSetting } from "../ui.jsx";
import { setVolume, VOLUME_SETTABLE } from "../player.js";
import { CAST_KIND, CAST_NAME, NATIVE_CAST } from "../cast.js";
import { useAudioFocus } from "../episode-player.js";
import { openOutput } from "../player-sheets.js";
import { showToast } from "../toast.js";
import { usePlayer, useVolume } from "../hooks/usePlayer.js";
import { NewsletterPanel } from "../components/Newsletter.jsx";
import {
  ConcertAlerts,
  ShowReminders,
  StationAlerts,
} from "../components/NotificationSettings.jsx";
import { RadioAlarmPanel } from "../components/RadioAlarm.jsx";
import { useNotificationTrouble } from "../notifications.js";
import { SocialLinks } from "../components/SocialLinks.jsx";
import {
  CALENDAR_URL,
  CONTACT_URL,
  DONATE_URL,
  PRIVACY_URL,
  STATION_EMAIL,
  trackDonate,
} from "../links.js";
import { reportingAvailable, reportingStore, setReporting } from "../analytics.js";
import { useLocalStore } from "../storage.js";
import { useFeatures } from "../features.js";

// The app's version, from package.json (see vite.config.js).
const VERSION = __APP_VERSION__;

// Says which app it's about, so the station can tell what to look at.
const REPORT_URL = `mailto:${STATION_EMAIL}?subject=${encodeURIComponent(
  `WXPN app ${VERSION} (${Capacitor.getPlatform()}) support`,
)}`;

// A row that leaves the app: for the web, or to write an email.
function LinkRow({ url, onClick, children }) {
  const web = url.startsWith("http");
  return (
    <a
      className="setting-row"
      href={url}
      // mail links open the mail app; only web links need a new tab
      target={web ? "_blank" : undefined}
      rel="noreferrer"
      onClick={onClick}
    >
      {children}
      <Icon name={web ? "out" : "mail"} size={17} />
    </a>
  );
}

const THEMES = [
  { value: "system", label: "Automatic" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

// Usage reporting (analytics.js), on unless the listener turns it off.
function UsageReporting() {
  const { on } = useLocalStore(reportingStore);
  const choose = (next) => {
    if (!setReporting(next) && !next)
      showToast(
        "Off for now. This device couldn’t save it, so check here next time you open WXPN.",
      );
  };
  return (
    <div className="alert-row">
      <span>
        <strong id="usage-label">Share app usage</strong>
        <small id="usage-note">
          Which screens and features are used, and errors, so WXPN can improve the app. Never who
          you are.
        </small>
      </span>
      <Switch on={on} onChange={choose} labelledBy="usage-label" describedBy="usage-note" />
    </div>
  );
}

export function SettingsScreen({
  alarm,
  updateAlarm,
  onAlarmEnabled,
  onTestAlarm,
  testingAlarm,
  appearance,
  onAppearance,
  onNavigate,
}) {
  const features = useFeatures();
  const volume = useVolume();
  const { casting } = usePlayer();
  const volumeSettable = VOLUME_SETTABLE && !casting;
  const onEpisode = useAudioFocus() === "episode";
  const trouble = useNotificationTrouble();
  return (
    <>
      <div className="page-heading">
        <h1>Settings</h1>
      </div>
      {trouble && (
        <p className="data-note" role="status">
          This phone didn’t take every notification WXPN set up (the alarm, reminders or station
          notifications). WXPN tries again each time you open it.
        </p>
      )}
      {/* Two columns on a wide screen, one on a phone: what the app does
          for the listener first, then how it plays and looks, and the
          station. */}
      <div className="settings-grid">
        <div>
          <RadioAlarmPanel
            alarm={alarm}
            updateAlarm={updateAlarm}
            onEnabled={onAlarmEnabled}
            onTest={onTestAlarm}
            testing={testingAlarm}
          />
          <ShowReminders onNavigate={onNavigate} />
          <StationAlerts />
          {features.concerts && <ConcertAlerts />}
        </div>
        <div>
          {/* Volume (not on iPhone, where the buttons set it, nor on a Cast
              device) and the audio output, where there is either. */}
          {(volumeSettable || CAST_KIND) && (
            <section className="settings-panel">
              <h2>Listening</h2>
              {volumeSettable && (
                <VolumeSetting label="Volume" value={volume} onChange={setVolume} />
              )}
              {CAST_KIND && (
                <button
                  className="setting-row full-width"
                  // What is in the player: the station, or an episode.
                  onClick={() => openOutput(onEpisode && !NATIVE_CAST ? "episode" : "live")}
                >
                  <span>
                    {onEpisode && NATIVE_CAST ? "Cast live radio" : CAST_NAME}
                    {/* Android casts the live stations only (cast.js). */}
                    {onEpisode && NATIVE_CAST && (
                      <small>Episodes play on this phone only. Casting pauses yours.</small>
                    )}
                  </span>
                  <Icon name="output" size={24} />
                </button>
              )}
            </section>
          )}
          <section className="settings-panel">
            <h2>Appearance</h2>
            <Segmented
              label="Color theme"
              variant="words"
              value={appearance}
              onChange={onAppearance}
              options={THEMES}
            />
          </section>
          <NewsletterPanel />
          <section className="settings-panel">
            <h2>Follow and support</h2>
            <SocialLinks />
            <LinkRow url={DONATE_URL} onClick={() => trackDonate("settings")}>
              Donate to WXPN
            </LinkRow>
            {/* While the Concerts tab is off (the build has none, or the
                station switched it off), the calendar is still a tap away. */}
            {!features.concerts && <LinkRow url={CALENDAR_URL}>Concert calendar</LinkRow>}
          </section>
          <section className="settings-panel">
            <h2>Help</h2>
            <LinkRow url={CONTACT_URL}>Contact the station</LinkRow>
            <LinkRow url={REPORT_URL}>Report a problem with the app</LinkRow>
          </section>
          <section className="settings-panel">
            <h2>Privacy</h2>
            <p className="data-note">
              Your favorites, alarm and settings stay on this device. There is no account.
            </p>
            {reportingAvailable() && <UsageReporting />}
            <LinkRow url={PRIVACY_URL}>Privacy policy</LinkRow>
          </section>
        </div>
      </div>
      <p className="settings-footer">
        <strong>WXPN 88.5 FM Philadelphia</strong>
        Listener-supported public radio
        <small>Version {VERSION}</small>
      </p>
    </>
  );
}
