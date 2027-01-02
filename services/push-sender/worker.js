// WXPN's push sender: a Cloudflare Worker that keeps the phones' push tokens
// and sends the station's notifications to them, through Google (FCM) for
// Android and Apple (APNs) for iOS. No npm packages; signing is WebCrypto.
//
//   POST /register   the app's registration (push.js; VITE_PUSH_REGISTER_URL)
//   POST /send       staff only (the send key): one notification to everyone
//   GET  /           the sending page for staff
//
// Setup is in README.md beside this file. The rules (what a registration and
// a notification may hold, the requests to Google and Apple) are in core.js.

import {
  MAX_REGISTER_BYTES,
  MAX_SEND_BYTES,
  allowedOrigins,
  apnsHeaders,
  apnsJwt,
  apnsPayload,
  apnsTokenGone,
  corsHeaders,
  fcmMessage,
  fcmTokenGone,
  googleAssertion,
  GOOGLE_TOKEN_URL,
  mapLimit,
  sameSecret,
  serviceAccount,
  validateMessage,
  routeOf,
  validateRegistration,
  retryableStatus,
  retryDelay,
} from "./core.js";
import { sendPage } from "./page.js";

// Tokens are kept in KV under this prefix, each with its record as metadata
// too, so a send reads a page of them in one list.
const PREFIX = "token:";
// Pages of a send already done, by send id and cursor (send), kept a day.
const SENT_PREFIX = "sent:";
const SENT_KEPT_S = 86400;
// How many tokens one /send request handles. Cloudflare's free plan allows
// 50 outside requests per request (the paid plan, 1,000), and the sending
// page asks for the next page until all are done. PAGE_SIZE changes it.
const PAGE_SIZE = 40;
// How many notifications are under way at once. CONCURRENCY changes it.
const CONCURRENCY = 6;
// When every one of at least this many tokens on a platform comes back
// "gone", the setup is more likely wrong than the tokens (a sandbox build's
// tokens sent to production, another Firebase project), so none are removed.
const SUSPICIOUS = 5;

const json = (value, status = 200, headers = {}) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });

// The request's body as JSON, refusing any larger than `max` bytes.
async function readJson(request, max) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > max) return { error: "Too large.", status: 413 };
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel().catch(() => {});
        return { error: "Too large.", status: 413 };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { value: JSON.parse(text + decoder.decode()) };
  } catch {
    return { error: "The body isn't JSON.", status: 400 };
  } finally {
    reader?.releaseLock();
  }
}

const sameList = (a = [], b = []) => a.join(",") === b.join(",");

// --- /register ---------------------------------------------------------------

async function register(request, env) {
  const cors = corsHeaders(request.headers.get("Origin"), allowedOrigins(env));
  if (!cors) return json({ error: "Not from the app." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ error: "POST only." }, 405, cors);

  // Anyone can call this, so each address gets only so many (wrangler.toml).
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (env.REGISTER_LIMIT && !(await env.REGISTER_LIMIT.limit({ key: ip })).success) {
    return json({ error: "Too many requests. Try again in a minute." }, 429, cors);
  }

  const body = await readJson(request, MAX_REGISTER_BYTES);
  if (body.error) return json({ error: body.error }, body.status, cors);
  const checked = validateRegistration(body.value, { iosVia: env.IOS_VIA });
  if (!checked.ok) return json({ error: checked.error }, 400, cors);
  const { token, platform, via, topics, version } = checked.value;
  const key = PREFIX + token;

  // No topics: the listener turned notifications off, so the token goes.
  if (!topics.length) {
    await env.TOKENS.delete(key);
    return json({ ok: true, subscribed: false }, 200, cors);
  }
  // The same again (a reinstall, a retry) isn't written twice: KV's free
  // plan allows 1,000 writes a day, and 100,000 reads. A new app version alone
  // isn't either, or every release would write every phone again.
  const known = await env.TOKENS.get(key, "json");
  if (known?.platform === platform && known.via === via && sameList(known.topics, topics)) {
    return json({ ok: true, subscribed: true }, 200, cors);
  }
  const record = {
    platform,
    ...(via ? { via } : {}),
    topics,
    version,
    updatedAt: new Date().toISOString(),
  };
  await env.TOKENS.put(key, JSON.stringify(record), { metadata: record });
  return json({ ok: true, subscribed: true }, 200, cors);
}

// --- Credentials, kept between requests while they're good -------------------

let google = null; // { email, token, expires }
let apple = null; // { keyId, jwt, made }

// For tests: forget the access tokens made so far.
export function forgetCredentials() {
  google = null;
  apple = null;
}

// A Google access token for FCM, from the service account (an hour each;
// a new one five minutes before that).
async function googleToken(account) {
  if (google?.email === account.client_email && google.expires > Date.now()) return google.token;
  const response = await fetch(account.token_uri || GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: await googleAssertion(account),
    }),
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || !answer.access_token) {
    throw new Error(`Google refused the service account (${answer.error || response.status}).`);
  }
  const lifetime = Number(answer.expires_in) || 3600;
  google = {
    email: account.client_email,
    token: answer.access_token,
    expires: Date.now() + (lifetime - 300) * 1000,
  };
  return google.token;
}

// The APNs token, made again after 40 minutes (Apple takes one for an hour
// and asks that it not be made more often than every 20 minutes).
async function appleToken(env) {
  if (apple?.keyId === env.APNS_KEY_ID && Date.now() - apple.made < 40 * 60000) return apple.jwt;
  apple = { keyId: env.APNS_KEY_ID, jwt: await apnsJwt(env), made: Date.now() };
  return apple.jwt;
}

const apnsHost = (env) =>
  env.APNS_SANDBOX === "true"
    ? "api.sandbox.push.apple.com"
    : env.APNS_HOST || "api.push.apple.com";

// --- Sending one ---------------------------------------------------------------

// A send, tried again up to twice when the service is rate limiting or
// briefly failing, so one busy moment doesn't leave phones without it.
// Retries come out of the request's allowance of outside requests
// (`budget.retries`), so a page never goes past Cloudflare's limit.
const SEND_RETRIES = 2;
async function postWithRetry(url, init, budget) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, init);
    if (
      response.ok ||
      !retryableStatus(response.status) ||
      attempt >= SEND_RETRIES ||
      !(budget?.retries > 0)
    ) {
      return response;
    }
    budget.retries--;
    // The refused answer is let go, so its connection is free for the next try.
    await response.body?.cancel().catch(() => {});
    await new Promise((resolve) =>
      setTimeout(resolve, retryDelay(attempt + 1, response.headers.get("Retry-After"))),
    );
  }
}

// "sent", "gone" (the token is dead) or an Error (anything else).
async function sendFcm(token, message, { account, accessToken, budget }) {
  const response = await postWithRetry(
    `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(fcmMessage(token, message)),
    },
    budget,
  );
  if (response.ok) return "sent";
  const answer = await response.json().catch(() => ({}));
  if (fcmTokenGone(response.status, answer)) return "gone";
  if (response.status === 401) google = null;
  return new Error(`FCM ${response.status} ${answer?.error?.status || ""}`.trim());
}

async function sendApns(token, message, { env, jwt, budget }) {
  const response = await postWithRetry(
    `https://${apnsHost(env)}/3/device/${token}`,
    {
      method: "POST",
      headers: apnsHeaders(jwt, env.APNS_BUNDLE_ID || "com.jacobsmedia.WXPN", message.sendId),
      body: JSON.stringify(apnsPayload(message)),
    },
    budget,
  );
  if (response.ok) return "sent";
  const answer = await response.json().catch(() => ({}));
  if (apnsTokenGone(response.status)) return "gone";
  if (answer?.reason === "ExpiredProviderToken" || answer?.reason === "InvalidProviderToken") {
    apple = null;
  }
  return new Error(`APNs ${response.status} ${answer?.reason || ""}`.trim());
}

// How tokens are sent, set up once per request for the routes needed
// ("fcm", "apns"; routeOf): a function per route, or the Error that stopped
// it being set up. Each token goes the way it was registered, so switching
// IOS_VIA leaves the iOS tokens already stored on APNs until their phones
// register again.
async function senders(env, routes, budget) {
  const out = {};
  if (routes.includes("fcm")) {
    try {
      const account = serviceAccount(env.FCM_SERVICE_ACCOUNT);
      const accessToken = await googleToken(account);
      out.fcm = (token, message) => sendFcm(token, message, { account, accessToken, budget });
    } catch (error) {
      out.fcm = error;
    }
  }
  if (routes.includes("apns")) {
    try {
      const jwt = await appleToken(env);
      out.apns = (token, message) => sendApns(token, message, { env, jwt, budget });
    } catch (error) {
      out.apns = error;
    }
  }
  return out;
}

// The tokens on one page of KV, with their records.
async function tokenPage(env, cursor, limit) {
  const page = await env.TOKENS.list({ prefix: PREFIX, limit, ...(cursor ? { cursor } : {}) });
  const tokens = await Promise.all(
    page.keys.map(async ({ name, metadata }) => ({
      token: name.slice(PREFIX.length),
      record: metadata?.platform ? metadata : await env.TOKENS.get(name, "json"),
    })),
  );
  return {
    tokens: tokens.filter((t) => ["ios", "android"].includes(t.record?.platform)),
    cursor: page.list_complete ? null : page.cursor,
  };
}

// --- /send -----------------------------------------------------------------------

async function send(request, env) {
  if (request.method !== "POST") return json({ error: "POST only." }, 405);
  if (!env.SEND_KEY) return json({ error: "SEND_KEY isn't set on the Worker." }, 503);
  const given = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!sameSecret(given, env.SEND_KEY)) {
    return json({ error: "The send key isn't right." }, 401, { "WWW-Authenticate": "Bearer" });
  }
  const body = await readJson(request, MAX_SEND_BYTES);
  if (body.error) return json({ error: body.error }, body.status);
  const checked = validateMessage(body.value);
  if (!checked.ok) return json({ error: checked.error }, 400);
  const message = checked.value;

  // A page of this send already sent (its answer lost on the way back, and
  // the page asking again): the same answer, and nothing sent twice.
  const doneKey = message.sendId ? `${SENT_PREFIX}${message.sendId}:${message.cursor || ""}` : null;
  if (doneKey) {
    const done = await env.TOKENS.get(doneKey, "json");
    if (done) return json(done);
  }

  const pageSize = Math.max(1, Math.min(Math.floor(Number(env.PAGE_SIZE) || PAGE_SIZE), 1000));
  const page = await tokenPage(env, message.cursor, pageSize);
  // Outside requests left for retries: the plan's limit (SUBREQUESTS, 50 on
  // the free plan), less one per token and a few for sign-in tokens.
  const limit = Math.floor(Number(env.SUBREQUESTS) || 50);
  const budget = { retries: Math.max(0, limit - page.tokens.length - 3) };
  const how = await senders(env, [...new Set(page.tokens.map((t) => routeOf(t.record)))], budget);

  const outcomes = await mapLimit(
    page.tokens,
    Number(env.CONCURRENCY) || CONCURRENCY,
    async ({ token, record }) => {
      const sender = how[routeOf(record)];
      if (typeof sender !== "function") return sender || new Error("Unknown platform");
      try {
        return await sender(token, message);
      } catch (error) {
        return error;
      }
    },
  );

  // Dead tokens are forgotten, unless every one on a delivery route came back dead.
  const counts = { sent: 0, failed: 0, removed: 0 };
  const errors = new Set();
  const warnings = [];
  const gone = { apns: [], fcm: [] };
  const tried = { apns: 0, fcm: 0 };
  outcomes.forEach((outcome, i) => {
    const { token, record } = page.tokens[i];
    const route = routeOf(record);
    tried[route]++;
    if (outcome === "sent") counts.sent++;
    else if (outcome === "gone") gone[route].push(token);
    else {
      counts.failed++;
      errors.add(outcome.message);
    }
  });
  const removing = [];
  for (const route of Object.keys(gone)) {
    const dead = gone[route];
    if (dead.length >= SUSPICIOUS && dead.length === tried[route]) {
      counts.failed += dead.length;
      warnings.push(
        `Every ${route.toUpperCase()} token was refused as unknown, so none were removed. ` +
          (route === "apns"
            ? "Check APNS_SANDBOX / APNS_HOST and APNS_BUNDLE_ID."
            : "Check that FCM_SERVICE_ACCOUNT is the app's Firebase project."),
      );
    } else {
      counts.removed += dead.length;
      removing.push(...dead);
    }
  }
  await Promise.all(removing.map((token) => env.TOKENS.delete(PREFIX + token)));

  const answer = { ...counts, cursor: page.cursor, errors: [...errors].slice(0, 5), warnings };
  if (doneKey) {
    await env.TOKENS.put(doneKey, JSON.stringify(answer), { expirationTtl: SENT_KEPT_S }).catch(
      () => {},
    );
  }
  return json(answer);
}

// --- The sending page ----------------------------------------------------------------

function page() {
  const nonce = base64Nonce();
  return new Response(sendPage(nonce), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": [
        "default-src 'none'",
        `script-src 'nonce-${nonce}'`,
        `style-src 'nonce-${nonce}'`,
        "connect-src 'self'",
        "form-action 'none'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
      ].join("; "),
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

const base64Nonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === "/register") return await register(request, env);
      if (pathname === "/send") return await send(request, env);
      if (pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
        return page();
      }
      return json({ error: "Not here." }, 404);
    } catch (error) {
      // KV or a service being down; the app tries again later.
      console.error(error);
      return json({ error: "Something went wrong; try again." }, 500);
    }
  },
};
