// The e-news sign-up: the app's side (enews.js) and the station's service
// (services/enews-signup). The list is a stand-in here (fetch is replaced),
// and every address is at example.com, which no one receives mail at.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fakeWindow } from "./fake-window.mjs";

fakeWindow();
const { validEmail, signUpForEnews, enewsStore } = await import("../enews.js");
const { default: worker } = await import("../services/enews-signup/worker.js");
const core = await import("../services/enews-signup/core.js");

const realFetch = globalThis.fetch;
let calls;
function answer(response) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (response instanceof Error) throw response;
    return response;
  };
}
beforeEach(() => enewsStore.set(null));
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("an address is trimmed, and a slip of the thumb is caught", () => {
  assert.equal(validEmail("  listener@example.com "), "listener@example.com");
  for (const bad of [
    "",
    "listener",
    "listener@",
    "@example.com",
    "a b@example.com",
    "x@example",
    "x@example.c",
  ]) {
    assert.equal(validEmail(bad), "", bad);
  }
  assert.equal(validEmail(`${"a".repeat(250)}@example.com`), "");
});

test("the app sends the address and where it came from, and remembers that it signed up", async () => {
  answer(new Response("{}", { status: 200 }));
  await signUpForEnews(" listener@example.com", "app-settings", {
    endpoint: "https://enews.example.com/",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://enews.example.com/");
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    email: "listener@example.com",
    source: "app-settings",
  });
  assert.equal(typeof enewsStore.getSnapshot().at, "number");
});

test("a refusal or no answer leaves the listener not signed up, so the form can say so", async () => {
  answer(new Response("{}", { status: 502 }));
  await assert.rejects(
    signUpForEnews("listener@example.com", "app-concerts", {
      endpoint: "https://enews.example.com/",
    }),
  );
  answer(new TypeError("offline"));
  await assert.rejects(
    signUpForEnews("listener@example.com", "app-concerts", {
      endpoint: "https://enews.example.com/",
    }),
  );
  assert.equal(enewsStore.getSnapshot(), null);
});

test("nothing is sent for a bad address or with no service set up", async () => {
  answer(new Response("{}", { status: 200 }));
  await assert.rejects(
    signUpForEnews("nope", "app-settings", { endpoint: "https://enews.example.com/" }),
  );
  await assert.rejects(signUpForEnews("listener@example.com", "app-settings", { endpoint: "" }));
  assert.equal(calls.length, 0);
});

const env = {
  LIST_URL: "https://list.example.com/handler",
  EMAIL_FIELD: "email",
  CONSENT_FIELD: "opt_in",
  SOURCE_FIELD: "app_source",
  ERROR_MATCH: "enews-error",
};
const signup = (body, { origin = "capacitor://localhost", method = "POST" } = {}) =>
  new Request("https://enews.example.com/", {
    method,
    headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });

test("the service passes the address on to the list as a form post with its field names", async () => {
  answer(new Response(null, { status: 302, headers: { Location: "https://xpn.org/thanks" } }));
  const response = await worker.fetch(
    signup({ email: "listener@example.com", source: "app-concerts" }),
    env,
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "capacitor://localhost");
  assert.equal(calls[0].url, env.LIST_URL);
  const form = new URLSearchParams(calls[0].init.body);
  assert.equal(form.get("email"), "listener@example.com");
  assert.equal(form.get("opt_in"), "Yes");
  assert.equal(form.get("app_source"), "app-concerts");
});

test("the list's error page, or no answer, is a refusal the app hears about", async () => {
  answer(new Response(null, { status: 302, headers: { Location: "https://xpn.org/enews-error" } }));
  assert.equal((await worker.fetch(signup({ email: "listener@example.com" }), env)).status, 502);
  answer(new TypeError("down"));
  assert.equal((await worker.fetch(signup({ email: "listener@example.com" }), env)).status, 502);
});

test("the service refuses other origins, bad addresses, and too many tries", async () => {
  answer(new Response("{}", { status: 200 }));
  assert.equal(
    (
      await worker.fetch(
        signup({ email: "listener@example.com" }, { origin: "https://evil.example.com" }),
        env,
      )
    ).status,
    403,
  );
  assert.equal((await worker.fetch(signup({ email: "nope" }), env)).status, 400);
  assert.equal(
    (await worker.fetch(signup({ email: "listener@example.com" }), { ...env, LIST_URL: "" }))
      .status,
    503,
  );
  const limited = { ...env, SIGNUP_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal(
    (await worker.fetch(signup({ email: "listener@example.com" }), limited)).status,
    429,
  );
  assert.equal(calls.length, 0);
  const preflight = await worker.fetch(signup(null, { method: "OPTIONS" }), env);
  assert.equal(preflight.status, 204);
});

test("a sign-up from anywhere else in the app is marked as the app's", () => {
  assert.deepEqual(
    core.validateSignup({ email: "listener@example.com", source: "elsewhere" }).value,
    {
      email: "listener@example.com",
      source: "app",
    },
  );
  assert.equal(core.validateSignup([]).ok, false);
});
