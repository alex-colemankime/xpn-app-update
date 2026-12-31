import { test } from "node:test";
import assert from "node:assert/strict";
import { createMediaKeys } from "../media-keys.js";

test("iPhone keys: presses reach the newest handler, and those with none are off", () => {
  const calls = [];
  let press;
  let listeners = 0;
  const setKey = createMediaKeys({
    call: (options) => calls.push(options),
    listen: (listener) => {
      listeners++;
      press = listener;
    },
  });
  const heard = [];
  setKey({ action: "nexttrack" }, () => heard.push("station"));
  setKey({ action: "seekforward" }, null);
  assert.deepEqual(calls, [
    { action: "nexttrack", enabled: true },
    { action: "seekforward", enabled: false },
  ]);
  press({ action: "nexttrack" });
  press({ action: "seekforward" });

  // An episode takes the keys.
  setKey({ action: "nexttrack" }, null);
  setKey({ action: "seekto" }, ({ seekTime }) => heard.push(seekTime));
  press({ action: "nexttrack" });
  press({ action: "seekto", seekTime: 90 });
  assert.deepEqual(heard, ["station", 90]);
  assert.equal(listeners, 1);
});
