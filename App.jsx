import {
  Activity,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { getPlayerSnapshot, playStream, subscribePlayer } from "./player.js";
import { useNowPlaying } from "./nowplaying.js";
import { SHOWS } from "./catalog.js";
import { useFavoriteItems } from "./favorites.js";
import { placeOf, useRoute } from "./hooks/useRoute.js";
import { useAppearance } from "./hooks/useAppearance.js";
import { useConcerts } from "./hooks/useConcerts.js";
import { useConcertAlerts } from "./hooks/useConcertAlerts.js";
import { useConcertAlertSettings } from "./concert-alerts.js";
import { useRadioAlarm } from "./hooks/useRadioAlarm.js";
import { useShowReminders } from "./hooks/useShowReminders.js";
import { useSpaceToPlay } from "./hooks/useSpaceToPlay.js";
import { useStationAlerts } from "./hooks/useStationAlerts.js";
import { useStationUpdates } from "./hooks/useStationUpdates.js";
import { useWatching } from "./hooks/useWatching.js";
import { AlarmBanner } from "./components/AlarmBanner.jsx";
import { Sidebar, TabBar, TITLES, TopBar } from "./components/Navigation.jsx";
import { NowPlayingSync } from "./components/NowPlayingSync.jsx";
import { PlayerBar } from "./components/PlayerBar.jsx";
import { ShowDetail } from "./components/ShowDetail.jsx";
import { StoryPage } from "./components/StoryPage.jsx";
import { HostSheet } from "./components/HostSheet.jsx";
import { hostBySlug } from "./hosts.js";
import { StationBanner } from "./components/StationUpdates.jsx";
import { OfflineNotice } from "./components/OfflineNotice.jsx";
import { Toast } from "./components/Toast.jsx";
import { ManualShare, Modal } from "./ui.jsx";
import { FullPlayer } from "./components/FullPlayer.jsx";
import { fullPlayer } from "./player-sheets.js";
import { OutputSheet } from "./components/OutputSheet.jsx";
import { HoldMenu } from "./components/HoldMenu.jsx";
import { readJson, writeJson } from "./storage.js";
import { ListenScreen } from "./screens/ListenScreen.jsx";
import { ShowsScreen } from "./screens/ShowsScreen.jsx";
import { LibraryScreen } from "./screens/LibraryScreen.jsx";
import { trackScreen } from "./analytics.js";
import { UpdatePrompt } from "./components/UpdatePrompt.jsx";
import { FootScrim, StatusScrim } from "./components/StatusScrim.jsx";
import { showToast } from "./toast.js";
import { useFeatures } from "./features.js";
import { retryImport } from "./retry-import.js";
import { ErrorBoundary, ScreenError } from "./error-boundary.jsx";

const ONBOARDED_KEY = "xpn.onboarded";

// Only the station choice, so the app shell does not re-render on every
// change between connecting, playing and paused.
const useStreamId = () => useSyncExternalStore(subscribePlayer, () => getPlayerSnapshot().streamId);

// Listen, Shows and Favorites are in the first download; the rest load just
// after. (The React Compiler keeps each screen's element while its inputs are
// unchanged, so screens re-render only when their own inputs change.)
// A load that fails while offline waits for the connection (retry-import.js).
const lazyNamed = (load, name) =>
  lazy(() => retryImport(load)().then((m) => ({ default: m[name] })));
const Concerts = lazyNamed(() => import("./screens/ConcertsScreen.jsx"), "ConcertsScreen");
const RoutedConcertSheet = lazyNamed(
  () => import("./components/ConcertRow.jsx"),
  "RoutedConcertSheet",
);
const Stories = lazyNamed(() => import("./screens/StoriesScreen.jsx"), "StoriesScreen");
const Videos = lazyNamed(() => import("./screens/VideosScreen.jsx"), "VideosScreen");
const Settings = lazyNamed(() => import("./screens/SettingsScreen.jsx"), "SettingsScreen");
const Welcome = lazyNamed(() => import("./components/Welcome.jsx"), "Welcome");
// The watch page's lazy component. React keeps a failed lazy load failed
// for good, so after one fails (ErrorBoundary below) the app makes a
// fresh one and the next Watch tries again.
const makeWatchPage = () => lazyNamed(() => import("./components/WatchPage.jsx"), "WatchPage");

// One screen of the app, shown or kept in the background. A hidden screen
// keeps its state, but its effects and subscriptions are paused (React
// Activity), so only the screen in front does any work.
function Screen({ id, current, children }) {
  const shown = current === id;
  return (
    <Activity mode={shown ? "visible" : "hidden"}>
      <section hidden={!shown} aria-label={TITLES[id]} data-screen>
        {/* A screen that can't load says so, and the rest of the app carries on. */}
        <ErrorBoundary fallback={<ScreenError />}>
          <Suspense
            fallback={
              <p className="screen-loading" role="status">
                Loading…
              </p>
            }
          >
            {children}
          </Suspense>
        </ErrorBoundary>
      </section>
    </Activity>
  );
}

export default function App() {
  const route = useRoute();
  const playlist = useNowPlaying(useStreamId());
  const features = useFeatures();
  // Concerts load only while the tab exists: the build has it and the
  // station hasn't switched it off (switching off stops a load under way).
  // Each feature in `features` already accounts for both (features.js). And
  // only once needed: on that screen, for a concert's link, or to check the
  // artists of saved songs (useConcertAlerts).
  const likesArtists = useFavoriteItems("songs").length > 0;
  const { enabled: concertAlertsOn } = useConcertAlertSettings();
  const concerts = useConcerts(
    features.concerts,
    route.screen === "concerts" || Boolean(route.concertId) || (likesArtists && concertAlertsOn),
  );
  const updates = useStationUpdates();
  const alarm = useRadioAlarm();
  const [appearance, setAppearance] = useAppearance();
  // A link to a video while the station has videos switched off: it isn't
  // opened, so the radio plays on, and the screen under it shows. (The station's
  // live video is its own: updates.js.)
  const videoOff = Boolean(route.videoId) && !features.videos;
  const { closeVideo } = route;
  useEffect(() => {
    if (!videoOff) return;
    closeVideo();
    showToast("Videos aren’t available right now.");
  }, [videoOff, closeVideo]);
  const watching = useWatching(
    videoOff ? { ...route, videoId: null } : route,
    updates.live,
    updates.loaded,
    updates.now,
  );
  useSpaceToPlay();

  // The first-run welcome, once. Not over a shared link (a story, show, host,
  // concert or video): that listener came for it.
  const [welcome, setWelcome] = useState(
    () =>
      !readJson(ONBOARDED_KEY, false) &&
      !route.storyId &&
      !route.showId &&
      !route.hostId &&
      !route.concertId &&
      !route.videoId &&
      !route.live,
  );
  const [WatchPage, setWatchPage] = useState(makeWatchPage);
  // Each time Favorites comes to the front, a new visit (LibraryScreen).
  const [favoritesVisit, setFavoritesVisit] = useState(0);
  const [lastScreen, setLastScreen] = useState(route.screen);
  if (lastScreen !== route.screen) {
    setLastScreen(route.screen);
    if (route.screen === "favorites") setFavoritesVisit((n) => n + 1);
  }
  const finishWelcome = () => {
    writeJson(ONBOARDED_KEY, true);
    setWelcome(false);
  };
  // Show heads-ups wait while the welcome is open, so they never cover it.
  useShowReminders(() => route.navigate("listen"), { paused: welcome });
  // A concert by an artist the listener likes, announced once.
  useConcertAlerts(concerts, route.navigate, features.concerts);
  useStationAlerts(updates.all, {
    onWatch: watching.watchLive,
    onListen: () => {
      if (watching.watching) route.closeVideo();
    },
  });

  // A screen the station has switched off (features.js) while it was open:
  // back to Listen.
  const screenOff = features[route.screen] === false;
  const { redirect } = route;
  useEffect(() => {
    if (screenOff) redirect("listen");
  }, [screenOff, redirect]);

  const main = useRef(null);
  useEffect(() => trackScreen(route.screen, TITLES[route.screen]), [route.screen]);
  // Each screen keeps its place, as a phone's tabs do: how far down it was
  // is noted as the listener leaves it (useRoute.js), and coming back to it
  // returns there (its tab, pressed again, goes to the top). Nothing runs
  // while scrolling. Focus moves to main, so screen readers announce the new
  // content. (Not on first load.) Before paint, so the screen never shows at
  // the wrong place first.
  const shownScreen = useRef(route.screen);
  const recentRequested = useRef(false);
  const fullOpen = useSyncExternalStore(fullPlayer.subscribe, fullPlayer.getSnapshot, () => null);
  useLayoutEffect(() => {
    const before = shownScreen.current;
    if (before === route.screen) return;
    shownScreen.current = route.screen;
    if (recentRequested.current && route.screen === "listen") return;
    // Read and Watch are views within Discover, not separate top-level tabs.
    // Switching views should leave the shared control in front and focused.
    const discoverSwitch =
      ["stories", "videos"].includes(before) && ["stories", "videos"].includes(route.screen);
    const place = discoverSwitch ? 0 : placeOf(route.screen);
    window.scrollTo({ top: place });
    const shell = main.current;
    if (discoverSwitch && shell) {
      const focusView = () => {
        const selected = shell.querySelector(
          'section[data-screen]:not([hidden]) [aria-label="Discover view"] [aria-pressed="true"]',
        );
        selected?.focus({ preventScroll: true });
        return Boolean(selected && document.activeElement === selected);
      };
      if (focusView()) return;
      shell.focus({ preventScroll: true });
      // The other view can be a cold lazy screen. Keep the focus request
      // tied to this route until its control appears, unless the listener
      // touches or tabs elsewhere first.
      const observer = new MutationObserver(() => {
        if (focusView()) stop();
      });
      const stop = () => {
        observer.disconnect();
        clearTimeout(timer);
        window.removeEventListener("pointerdown", stop, true);
        window.removeEventListener("keydown", stop, true);
      };
      const timer = setTimeout(stop, 3000);
      observer.observe(shell, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden", "aria-pressed"],
      });
      window.addEventListener("pointerdown", stop, true);
      window.addEventListener("keydown", stop, true);
      return stop;
    }
    shell?.focus({ preventScroll: true });
    // A screen coming back can finish laying out a moment later (its
    // effects run again as it shows), so a place near its end may not
    // exist yet. As it grows, the place is tried again, for three seconds at
    // most (a long list on a slow phone takes a while), and never once the
    // listener has moved.
    if (Math.round(window.scrollY) >= Math.round(place) || !window.ResizeObserver) return;
    const growing = new ResizeObserver(() => {
      window.scrollTo({ top: place });
      if (Math.round(window.scrollY) >= Math.round(place)) stop();
    });
    const moved = ["wheel", "touchstart", "keydown", "pointerdown"];
    const stop = () => {
      growing.disconnect();
      clearTimeout(timer);
      for (const type of moved) window.removeEventListener(type, stop, true);
    };
    const timer = setTimeout(stop, 3000);
    for (const type of moved) window.addEventListener(type, stop, { capture: true, passive: true });
    growing.observe(document.body);
    return stop;
  }, [route.screen]);

  // The full player consumes its history entry before this effect runs.
  // Move to the actual playlist only after its modal and any underlying
  // detail are gone; the normal tab scroll restoration must not undo it.
  const listenRoot =
    route.screen === "listen" &&
    !route.storyId &&
    !route.showId &&
    !route.hostId &&
    !route.concertId &&
    !route.videoId &&
    !route.live;
  useEffect(() => {
    if (!recentRequested.current || fullOpen) return;
    recentRequested.current = false;
    if (!listenRoot) return;
    const heading = document.getElementById("recent-heading");
    heading?.scrollIntoView({ block: "start" });
    heading?.focus({ preventScroll: true });
  }, [listenRoot, fullOpen]);

  const savedShows = useFavoriteItems("shows");
  const savedEpisodes = useFavoriteItems("episodes");
  const savedEpisode = savedEpisodes.find((ep) => ep.show === route.showId);
  const show = route.showId
    ? SHOWS[route.showId] ||
      savedShows.find((s) => s.id === route.showId) ||
      (savedEpisode && {
        id: route.showId,
        name: savedEpisode.showName || "WXPN",
        img: savedEpisode.image,
        times: [],
      }) ||
      null
    : null;

  const host = route.hostId ? hostBySlug(route.hostId) : null;
  // The story's own swipe completes before the route closes. Once gone,
  // do not keep an invisible native modal blocking the tab bar.
  const storyId = features.stories ? route.storyId : null;

  const openListen = () => route.navigate("listen");
  const openRecent = () => {
    recentRequested.current = true;
    openListen();
  };
  const openEpisode = ({ story, show: showId, id }) =>
    story ? route.openStory(story) : route.openShow(showId, id);
  const playerBar = (
    <PlayerBar playlist={playlist} onOpen={openListen} onOpenEpisode={openEpisode} />
  );

  return (
    <div className="app-layout">
      <StatusScrim />
      <a
        href="#main-content"
        className="skip-link"
        onClick={(e) => {
          // The hash is the router's; move focus without navigating.
          e.preventDefault();
          main.current?.querySelector(".page-content")?.focus();
        }}
      >
        Skip to content
      </a>
      <Sidebar screen={route.screen} navigate={route.navigate} />
      <main
        className="main-shell"
        id="main-content"
        ref={main}
        tabIndex={-1}
        data-screen={route.screen}
        aria-label={TITLES[route.screen]}
      >
        <TopBar
          screen={route.screen}
          navigate={route.navigate}
          toggleSettings={route.toggleSettings}
        />
        {alarm.ringing && (
          <AlarmBanner
            alarm={alarm.alarm}
            ringTime={alarm.ringTime}
            onSnooze={alarm.snooze}
            onDismiss={alarm.dismiss}
            onKeep={alarm.keep}
          />
        )}
        <OfflineNotice />
        <StationBanner
          banner={updates.banner}
          live={updates.live}
          liveDismissed={updates.liveDismissed}
          onWatch={watching.watchLive}
          onListenScreen={route.screen === "listen"}
        />
        <div className="page-content" tabIndex={-1}>
          <Screen id="listen" current={route.screen}>
            <ListenScreen
              playlist={playlist}
              live={updates.live}
              onWatch={watching.watchLive}
              onOpenShow={route.openShow}
            />
          </Screen>
          <Screen id="shows" current={route.screen}>
            <ShowsScreen onOpen={route.openShow} onOpenHost={route.openHost} />
          </Screen>
          {features.stories && (
            <Screen id="stories" current={route.screen}>
              <Stories />
            </Screen>
          )}
          {features.videos && (
            <Screen id="videos" current={route.screen}>
              <Videos onWatch={watching.watchVideo} />
            </Screen>
          )}
          {features.concerts && (
            <Screen id="concerts" current={route.screen}>
              <Concerts result={concerts} />
            </Screen>
          )}
          <Screen id="favorites" current={route.screen}>
            <LibraryScreen
              visit={favoritesVisit}
              onOpenShow={route.openShow}
              onOpenVideo={watching.watchVideo}
              onNavigate={route.navigate}
            />
          </Screen>
          <Screen id="settings" current={route.screen}>
            <Settings
              appearance={appearance}
              onAppearance={setAppearance}
              alarm={alarm.alarm}
              updateAlarm={alarm.updateAlarm}
              onAlarmEnabled={alarm.setEnabled}
              onTestAlarm={alarm.test}
              testingAlarm={alarm.testing}
              onNavigate={route.navigate}
            />
          </Screen>
        </div>
      </main>
      <NowPlayingSync playlist={playlist} />
      <FootScrim />
      {playerBar}
      <TabBar screen={route.screen} navigate={route.navigate} />
      {storyId && (
        <ErrorBoundary
          onError={() => {
            showToast("That story couldn’t be shown.");
            route.closeStory();
          }}
        >
          <StoryPage
            id={storyId}
            player={playerBar}
            onClose={route.closeStory}
            onOpenHost={route.openHost}
          />
        </ErrorBoundary>
      )}
      {route.showId && !show && (
        <Modal title="Show unavailable" routed onClose={route.closeShow}>
          <div className="detail-body">This show is no longer in the guide.</div>
        </Modal>
      )}
      {show && (
        <ErrorBoundary
          key={show.id}
          onError={() => {
            showToast("That show couldn’t be shown.");
            route.closeShow();
          }}
        >
          <ShowDetail
            key={show.id}
            show={show}
            episodeId={route.episodeId}
            restorePlace={window.history.state?.detailPlace}
            onCloseEpisode={route.closeEpisode}
            onClose={route.closeShow}
            onListen={() => route.navigate("listen")}
            onNavigate={route.navigate}
            onWatch={watching.watchVideo}
            onOpenHost={route.openHost}
          />
        </ErrorBoundary>
      )}
      {host && (
        <HostSheet
          key={host.slug}
          host={host}
          restorePlace={window.history.state?.detailPlace}
          onClose={route.closeShow}
          onOpenShow={route.openShow}
        />
      )}
      <UpdatePrompt />
      {/* Laid over the app; one that can't load steps aside rather than
          taking the app down with it (error-boundary.jsx). */}
      <ErrorBoundary>
        <Suspense fallback={null}>
          {welcome && !show && !host && (
            <Welcome
              onDone={finishWelcome}
              onListen={() => {
                playStream();
                finishWelcome();
              }}
            />
          )}
        </Suspense>
      </ErrorBoundary>
      {route.concertId && features.concerts && (
        <ErrorBoundary>
          <Suspense fallback={null}>
            <RoutedConcertSheet concertId={route.concertId} result={concerts} />
          </Suspense>
        </ErrorBoundary>
      )}
      <ErrorBoundary
        key={watching.watching ? "watching" : "closed"}
        onError={() => {
          showToast("That video couldn’t load. Please try again in a few minutes.");
          setWatchPage(makeWatchPage);
          route.closeVideo();
        }}
      >
        <Suspense fallback={null}>
          {watching.watching && (
            <WatchPage
              videoId={route.videoId}
              live={watching.live}
              onPick={watching.watchVideo}
              onClose={route.closeVideo}
            />
          )}
        </Suspense>
      </ErrorBoundary>
      {route.live && !watching.watching && !updates.loaded && (
        <Modal title="Live video" routed onClose={route.closeVideo}>
          <div className="detail-body">
            <p role="status">
              {updates.failed ? "Couldn’t check for a live video." : "Checking for a live video…"}
            </p>
            {updates.failed && (
              <button className="secondary-button" onClick={updates.retry}>
                Try again
              </button>
            )}
          </div>
        </Modal>
      )}
      <FullPlayer playlist={playlist} onListen={openRecent} onOpenEpisode={openEpisode} />
      <OutputSheet />
      <Toast />
      <HoldMenu />
      <ManualShare />
    </div>
  );
}
