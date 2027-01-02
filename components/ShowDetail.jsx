import { useState } from "react";
import { Icon, Art, Modal, share } from "../ui.jsx";
import { onAirAt, nextAiringOf, untilLabel } from "../catalog.js";
import { deviceIsEastern } from "../time.js";
import { useFavoriteItems } from "../favorites.js";
import { playStation } from "../player.js";
import { SaveButton } from "./SaveButton.jsx";
import { useNow } from "../hooks/useNow.js";
import { enableReminders, useReminderSettings } from "../hooks/useShowReminders.js";
import { VIDEO_SECTIONS } from "../config.js";
import { archiveSearching, episodesOf, useArchive } from "../archive.js";
import { EpisodeDetail, EpisodeRow } from "./Archive.jsx";
import { useVideos } from "../videos.js";
import { VideoCard } from "./VideoCard.jsx";
import { recordVars, useArtTint, washVars } from "../art-tint.js";
import { useFeatures } from "../features.js";
import { counted } from "../text.js";
import { HostLine } from "./HostSheet.jsx";

// Right after a follow, while the reason is obvious, the sheet offers
// reminders (only if they are off and the show has a schedule). Inline rather
// than a toast, because the sheet is modal: a toast's button would sit
// behind it.
function ReminderOffer({ show, onDone }) {
  const { enabled } = useReminderSettings();
  if (enabled || !show.schedule?.length) return null;
  return (
    <div className="reminder-offer" role="status">
      <Icon name="bell" size={18} />
      <span>Get a reminder before {show.name} starts?</span>
      <button
        className="text-button"
        onClick={async () => {
          if (await enableReminders()) onDone();
        }}
      >
        Remind me
      </button>
    </div>
  );
}

// "Next on air: Tomorrow at 2pm", in the listener's own time. While the show
// is on, the row below says so instead.
function Airing({ show }) {
  const now = new Date(useNow());
  if (onAirAt(now)?.show.id === show.id) return null;
  const next = nextAiringOf(show, now);
  return next ? <p className="airing">Next on air: {next.label}</p> : null;
}

// While the show is on the air: a row saying so that plays the station live.
// It never looks like an episode's Play, since it isn't one.
function OnAirRow({ show, onListen }) {
  const now = new Date(useNow());
  const onAirNow = onAirAt(now);
  if (onAirNow?.show.id !== show.id) return null;
  return (
    <button className="show-on-air" onClick={onListen}>
      <span className="show-on-air-text">
        <span className="on-air-label">On air now, {untilLabel(onAirNow)}</span>
        <strong>Listen live on WXPN</strong>
      </span>
      <span className="show-on-air-key" aria-hidden="true">
        <Icon name="onAir" size={20} />
      </span>
    </button>
  );
}

// A show with a video collection of its own (config.js): its newest few,
// and the way into the rest, in Discover › Watch.
const videoSectionOf = (show) =>
  VIDEO_SECTIONS.find((s) => s.label.toLowerCase() === show.name.toLowerCase());
function ShowVideos({ show, onNavigate, onWatch }) {
  const { sections } = useVideos();
  const section = sections.find((s) => s.playlist === videoSectionOf(show)?.playlist);
  if (!section?.videos.length) return null;
  return (
    <>
      <div className="section-heading">
        <h3>Videos</h3>
        <button className="text-button" onClick={() => onNavigate("videos")}>
          More videos
        </button>
      </div>
      <div className="video-grid show-videos">
        {section.videos.slice(0, 4).map((video) => (
          <VideoCard key={video.id} video={video} onWatch={onWatch} within={show.name} />
        ))}
      </div>
    </>
  );
}

// A show's sheet, washed in the show's own color: who hosts it and when,
// Follow, a row to listen while it is on the air, its videos and
// its recent broadcasts; or one of those broadcasts, opened.
export function ShowDetail({
  show,
  episodeId,
  restorePlace,
  onCloseEpisode,
  onClose,
  onListen,
  onNavigate,
  onWatch,
  onOpenHost,
}) {
  // The show's recent broadcasts from the archive. A saved episode still
  // opens (and plays) once the archive's list has moved on.
  const archive = useArchive();
  const features = useFeatures();
  const saved = useFavoriteItems("episodes");
  const archived = episodesOf(archive, show.id);
  const listed = [
    ...archived,
    ...saved.filter((ep) => ep.show === show.id && !archived.some((item) => item.id === ep.id)),
  ];
  const [offer, setOffer] = useState(false);
  const episode =
    episodeId &&
    (archived.find((ep) => ep.id === episodeId) ||
      saved.find((ep) => ep.id === episodeId && ep.show === show.id));
  // The sheet takes a light wash of the show's own color (its artwork's), so
  // each show's page carries a little of its branding.
  const tint = useArtTint(show.img, show.tint || null);
  const listen = () => {
    // Every show in the guide airs on 88.5 FM.
    playStation("xpn");
    onListen();
  };
  return (
    <Modal
      title={show.name}
      onClose={onClose}
      routed
      showDetail
      restorePlace={restorePlace}
      className={tint ? "show-dialog" : ""}
      style={tint ? { ...washVars("show", tint, [0.12, 0.14]), ...recordVars(tint) } : undefined}
    >
      <div className="detail-body">
        {episode ? (
          <EpisodeDetail show={show} episode={episode} onBack={onCloseEpisode} />
        ) : (
          <>
            {episodeId && (
              <p role="status" className="subtle">
                {archiveSearching(archive)
                  ? "Looking for this episode…"
                  : "This episode is no longer available in the archive."}
              </p>
            )}
            <div className="show-detail-hero">
              <Art src={show.img} alt="" />
              <div>
                {/* Who hosts it, said as a line, not labeled: "with Raina
                    Douris & Stephen Kallao". */}
                {show.host && (
                  <h3 className="show-hosts">
                    <span className="show-hosts-with">with </span>
                    <HostLine show={show} onOpenHost={onOpenHost} />
                  </h3>
                )}
                <ul className="show-times">
                  {(show.times || []).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                {show.schedule?.length > 0 && !deviceIsEastern() && (
                  <p className="subtle">Eastern time</p>
                )}
                <Airing show={show} />
                {/* Follow is a word with its heart, underlined while followed,
                    as every choice in the app is marked; no pill. */}
                <SaveButton type="shows" item={show} className="follow-word" onToggle={setOffer}>
                  {(saved) => (saved ? "Following" : "Follow show")}
                </SaveButton>
                {show.page && (
                  <button
                    className="icon-button show-share"
                    aria-label={`Share ${show.name}`}
                    onClick={() => share(show.name, `${show.name} on WXPN`, show.page)}
                  >
                    <Icon name="shareAlt" size={19} />
                  </button>
                )}
              </div>
            </div>
            {offer && <ReminderOffer show={show} onDone={() => setOffer(false)} />}
            <OnAirRow show={show} onListen={listen} />
            <p className="show-description">{show.desc}</p>
            {features.videos && videoSectionOf(show) && (
              <ShowVideos show={show} onNavigate={onNavigate} onWatch={onWatch} />
            )}
            {features.archive && listed.length > 0 && (
              <>
                <div className="section-heading">
                  <h3>Episodes</h3>
                  <span className="subtle">{counted(listed.length, "episodes")}</span>
                </div>
                {listed.map((ep) => (
                  <EpisodeRow key={ep.id} episode={ep} />
                ))}
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
