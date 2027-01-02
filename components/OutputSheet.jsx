import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CAST_KIND, NATIVE_CAST, thisDevice } from "../cast.js";
import { useEpisodePlayer } from "../episode-player.js";
import {
  chooseAudioOutput,
  chooseEpisodeOutput,
  useCastRoutes,
  useOutput,
  usePlayer,
  useVolume,
} from "../hooks/usePlayer.js";
import {
  VOLUME_SETTABLE,
  castTo,
  findCastRoutes,
  promptCast,
  setVolume,
  stopCasting,
} from "../player.js";
import { closeOutput, outputSheet } from "../player-sheets.js";
import { Icon, Modal } from "../ui.jsx";

const HANDHELD = thisDevice() !== "This computer";
const close = closeOutput;

// Where the sound plays: the device it is on now, with what it's playing, then
// the others. The Android app finds the Cast devices itself and lists them.
// Nowhere else may an app see them (cast.js): there, one large key opens the
// system's own list, which has them all.
export function OutputSheet() {
  const source = useSyncExternalStore(outputSheet.subscribe, outputSheet.getSnapshot, () => null);
  return source ? <Output source={source} /> : null;
}

function Output({ source }) {
  const { name, away } = useOutput();
  const { playing, track, station, castDevice } = usePlayer();
  const episode = useEpisodePlayer();
  const volume = useVolume();
  const live = source === "live";
  const on = live ? playing : episode.status === "playing";
  const what = live ? track?.title || station.label : episode.episode?.title;
  const artist = live && track?.artist;
  return (
    <Modal title="Connect" onClose={close} className="card-dialog output-sheet">
      <div className="output-body">
        <div className="output-now" data-on={on || undefined}>
          <div>
            <strong>{name}</strong>
            <p>
              {on && <Bars />}
              <span>
                {on ? what : "Ready to play"}
                {on && artist && <span className="output-artist">{artist}</span>}
              </span>
            </p>
          </div>
          <Icon name={away ? "speaker" : HANDHELD ? "phone" : "output"} size={36} />
        </div>
        {VOLUME_SETTABLE && !castDevice && (
          <label className="output-volume">
            <Icon name="volume" size={22} />
            <input
              aria-label="Volume"
              type="range"
              className="slim-range"
              min="0"
              max="100"
              value={volume}
              onChange={(e) => setVolume(+e.target.value)}
              style={{ "--fill": `${volume}%` }}
            />
          </label>
        )}
        {NATIVE_CAST ? (
          <CastDevices here={castDevice} />
        ) : (
          <button
            className="output-system"
            onClick={live ? chooseAudioOutput : chooseEpisodeOutput}
          >
            <Icon name={CAST_KIND} size={24} />
            {CAST_KIND === "airplay" ? "AirPlay & Bluetooth" : "Speakers & TVs"}
          </button>
        )}
      </div>
    </Modal>
  );
}

// Three bars, as a level meter shows them, still (docs/design-system.md: nothing
// pulses).
const Bars = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
    <rect x="0" y="6" width="3" height="8" rx="1" />
    <rect x="5.5" y="1" width="3" height="13" rx="1" />
    <rect x="11" y="4" width="3" height="10" rx="1" />
  </svg>
);

function CastDevices({ here }) {
  const routes = useCastRoutes();
  const [none, setNone] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    let stop = null;
    let gone = false;
    const timer = setTimeout(() => setWaiting(false), 8000);
    findCastRoutes().then(
      (found) => (gone ? found() : (stop = found)),
      () => gone || setNone(true),
    );
    return () => {
      gone = true;
      clearTimeout(timer);
      stop?.();
    };
  }, [attempt]);
  const others = (routes || []).filter((route) => route.name !== here);
  const run = async (id, action, failure, done) => {
    if (busy.current) return;
    busy.current = true;
    setPending(id);
    setError("");
    try {
      await action();
      if (alive.current) done?.();
    } catch {
      if (alive.current) setError(failure);
    } finally {
      busy.current = false;
      if (alive.current) setPending(null);
    }
  };
  if (none)
    return (
      <>
        <button
          className="output-system"
          disabled={pending !== null}
          onClick={() => run("picker", promptCast, "Couldn’t open the device list. Try again.")}
        >
          <Icon name="cast" size={24} />
          Speakers & TVs
        </button>
        {error && (
          <p className="output-note" role="alert">
            {error}
          </p>
        )}
      </>
    );
  return (
    <>
      <ul className="output-list">
        {here && (
          <li>
            <button
              disabled={pending !== null}
              onClick={() =>
                run("phone", stopCasting, "Couldn’t return audio to this phone. Try again.")
              }
            >
              <Icon name="phone" size={26} />
              {pending === "phone" ? "Disconnecting…" : "This phone"}
            </button>
          </li>
        )}
        {others.map((route) => (
          <li key={route.id}>
            <button
              disabled={pending !== null}
              onClick={() =>
                run(
                  route.id,
                  () => castTo(route.id),
                  "Couldn’t connect to that device. Try again.",
                  close,
                )
              }
            >
              <Icon name={route.tv ? "tv" : "speaker"} size={26} />
              {route.name}
              {pending === route.id ? " · Connecting…" : ""}
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p className="output-note" role="alert">
          {error}
        </p>
      )}
      {!others.length && (
        <p className="output-note" role="status">
          {waiting
            ? "Looking for Cast speakers and TVs. They need to be on, and on the same Wi‑Fi as this phone."
            : "No other devices found yet. Check that they’re on the same Wi‑Fi."}
        </p>
      )}
      {!others.length && !waiting && (
        <button
          className="text-button"
          disabled={pending !== null}
          onClick={() => {
            setWaiting(true);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </button>
      )}
    </>
  );
}
