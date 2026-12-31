// The iPhone's lock screen, headset and CarPlay controls. Two things there speak
// for the app: the media session plugin, and the web view itself, which plays
// the sound and shows the page's title and its own keys unless told otherwise.
// iOS shows one or the other, and it isn't always the same one, so both are told
// the same things here (player.js; the plugin's side is in patches/).
//   call(method, ...args)   the plugin
//   session                 the web view's own navigator.mediaSession, if any
//   Metadata                the web view's MediaMetadata
export function createPhoneControls({ call, session, Metadata }) {
  // The plugin takes no functions: it says when a key is pressed, and the app
  // keeps what each does.
  const handlers = new Map();
  let listening = false;
  // A web view that doesn't know a key, or refuses a value, goes without it.
  const tell = (say) => {
    try {
      if (session) say();
    } catch {
      /* unsupported here */
    }
  };
  return {
    setMetadata(metadata) {
      call("setMetadata", metadata);
      tell(() => {
        session.metadata = new Metadata(metadata);
      });
    },
    setPlaybackState(state) {
      call("setPlaybackState", state);
      tell(() => {
        session.playbackState = state.playbackState;
      });
    },
    // The plugin keeps its last values unless given new ones, so for no
    // position it is given `none`; the web view forgets them when given none.
    setPositionState(state, none) {
      call("setPositionState", state || none);
      tell(() => session.setPositionState(state));
    },
    setActionHandler({ action }, handler) {
      if (!listening) {
        listening = true;
        call("addListener", "actionHandler", (pressed) => handlers.get(pressed?.action)?.(pressed));
      }
      if (handler) handlers.set(action, handler);
      else handlers.delete(action);
      call("setActionHandler", { action, enabled: Boolean(handler) });
      tell(() => session.setActionHandler(action, handler || null));
    },
  };
}
