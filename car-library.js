// What the car's lists show and act on (car.js, startCarAudio): the station's
// songs, WXPN's show on the air, past broadcasts and Favorites, all from the
// app's own stores, so the car and the app never disagree.

import { getArchive, loadArchive, subscribeArchive } from "./archive.js";
import { SHOWS, onAirAt } from "./catalog.js";
import { episodeControls, playEpisode } from "./episode-player.js";
import { getFavorite, songId, subscribeFavorites, toggleFavorite } from "./favorites.js";
import { featureOn, subscribeFeatures } from "./features.js";
import { getSongs, subscribeSongs } from "./nowplaying.js";
import { setCarLines } from "./player.js";

const episodes = () => (featureOn("archive") ? getArchive().episodes : []);
const named = (episode) => ({
  ...episode,
  showName: episode.showName || SHOWS[episode.show]?.name || "WXPN",
});

export const carLibrary = {
  songs: getSongs,
  episodes,
  onAir: () => onAirAt(),
  isSaved: (type, item) => Boolean(getFavorite(type, item)),
  setLines: setCarLines,
  load: () => loadArchive(),
  // A song in the list by its id; without one, what is playing. A toggle, as
  // the app's hearts are, but with no notice: nobody is looking at the phone.
  heart(id) {
    const { tracks, live } = getSongs();
    if (id) {
      const song = tracks.find((t) => songId(t) === id);
      return song && toggleFavorite("songs", song);
    }
    const playing = episodeControls.current()?.episode;
    if (playing) return toggleFavorite("episodes", named(playing));
    return live && toggleFavorite("songs", live);
  },
  follow: (id) => Object.hasOwn(SHOWS, id) && toggleFavorite("shows", SHOWS[id]),
  playEpisode(id) {
    const episode = episodes().find((e) => e.id === id);
    if (episode) playEpisode(episode);
  },
  subscribe(listener) {
    const stops = [subscribeSongs, subscribeArchive, subscribeFavorites, subscribeFeatures].map(
      (subscribe) => subscribe(listener),
    );
    return () => stops.forEach((stop) => stop());
  },
};
