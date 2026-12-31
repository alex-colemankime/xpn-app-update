// The iPhone's lock screen, headset and CarPlay keys. The media session plugin
// takes no functions there: it switches each key on, and says when one is
// pressed. So the app keeps the functions, tells it which keys are off, and
// answers what it hears (player.js; the plugin's side is in patches/).
//   call(options)     the plugin's setActionHandler
//   listen(listener)  hears { action, seekTime } for each press
export function createMediaKeys({ call, listen }) {
  const handlers = new Map();
  let listening = false;
  return ({ action }, handler) => {
    if (!listening) {
      listening = true;
      listen((pressed) => handlers.get(pressed?.action)?.(pressed));
    }
    if (handler) handlers.set(action, handler);
    else handlers.delete(action);
    call({ action, enabled: Boolean(handler) });
  };
}
