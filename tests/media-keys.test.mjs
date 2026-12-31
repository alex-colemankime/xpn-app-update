import { test } from "node:test";
import assert from "node:assert/strict";
import { createPhoneControls } from "../media-keys.js";

function setup(session) {
  const calls = [];
  const controls = createPhoneControls({
    call: (...args) => calls.push(args),
    session,
    Metadata: class {
      constructor(metadata) {
        Object.assign(this, metadata);
      }
    },
  });
  const press = (pressed) => calls.find(([m]) => m === "addListener")[2](pressed);
  return { calls, controls, press };
}

test("iPhone keys: presses reach the newest handler, and those with none are off", () => {
  const { calls, controls, press } = setup();
  const heard = [];
  controls.setActionHandler({ action: "nexttrack" }, () => heard.push("station"));
  controls.setActionHandler({ action: "seekforward" }, null);
  assert.deepEqual(
    calls.filter(([m]) => m === "setActionHandler").map(([, options]) => options),
    [
      { action: "nexttrack", enabled: true },
      { action: "seekforward", enabled: false },
    ],
  );
  press({ action: "nexttrack" });
  press({ action: "seekforward" });

  // An episode takes the keys.
  controls.setActionHandler({ action: "nexttrack" }, null);
  controls.setActionHandler({ action: "seekto" }, ({ seekTime }) => heard.push(seekTime));
  press({ action: "nexttrack" });
  press({ action: "seekto", seekTime: 90 });
  assert.deepEqual(heard, ["station", 90]);
  assert.equal(calls.filter(([m]) => m === "addListener").length, 1);
});

test("iPhone controls: the web view is told the same as the plugin", () => {
  const keys = {};
  const positions = [];
  const session = {
    setActionHandler(action, handler) {
      if (action === "stop") throw new TypeError("unknown key");
      keys[action] = handler;
    },
    setPositionState: (state) => positions.push(state),
  };
  const { calls, controls } = setup(session);
  const next = () => {};
  controls.setMetadata({ title: "Motion Sickness" });
  controls.setPlaybackState({ playbackState: "playing" });
  controls.setPositionState(undefined, { duration: 0 });
  controls.setActionHandler({ action: "stop" }, next);
  controls.setActionHandler({ action: "nexttrack" }, next);
  controls.setActionHandler({ action: "seekforward" }, undefined);
  assert.equal(session.metadata.title, "Motion Sickness");
  assert.equal(session.playbackState, "playing");
  assert.deepEqual(positions, [undefined]);
  assert.deepEqual(keys, { nexttrack: next, seekforward: null });
  assert.deepEqual(calls.find(([m]) => m === "setPositionState")[1], { duration: 0 });
});
