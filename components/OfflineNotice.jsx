import { useOffline } from "../hooks/useOffline.js";

// A quiet line while the phone has no connection, so a stream that won't
// start or a list that won't load explains itself. Saved songs, shows and
// settings all still work; the radio reconnects on its own when the
// connection returns (player.js).
export function OfflineNotice() {
  if (!useOffline()) return null;
  return (
    <p className="offline-notice" role="status">
      You’re offline. The radio and new content come back when you reconnect.
    </p>
  );
}
