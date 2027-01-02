// WXPN's e-news sign-up service: a Cloudflare Worker that takes the address a
// listener types in the app (enews.js; VITE_ENEWS_SIGNUP_URL) and passes it
// on to the station's email list, so signing up takes one key in the app
// instead of a trip to xpn.org's form. No npm packages.
//
//   POST /   { "email": "...", "source": "app-settings" | "app-concerts" }
//
// Setup is in README.md beside this file; the rules are in core.js.

import {
  MAX_BODY_BYTES,
  allowedOrigins,
  corsHeaders,
  listRequest,
  listTookIt,
  validateSignup,
} from "./core.js";

const json = (value, status = 200, headers = {}) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });

async function readJson(request) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY_BYTES) return { error: "Too large.", status: 413 };
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    return { error: "Too large.", status: 413 };
  }
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { error: "The body isn't JSON.", status: 400 };
  }
}

export default {
  async fetch(request, env = {}) {
    const cors = corsHeaders(request.headers.get("Origin"), allowedOrigins(env));
    if (cors === null) return json({ error: "Not allowed." }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ error: "Not found." }, 404, cors);
    if (!env.LIST_URL) return json({ error: "The list isn't set up." }, 503, cors);

    // Anyone can call this, so each address gets only so many (wrangler.toml).
    const ip = request.headers.get("CF-Connecting-IP") || "";
    if (env.SIGNUP_LIMIT && !(await env.SIGNUP_LIMIT.limit({ key: ip })).success) {
      return json({ error: "Too many requests. Try again in a minute." }, 429, cors);
    }

    const body = await readJson(request);
    if (body.error) return json({ error: body.error }, body.status, cors);
    const checked = validateSignup(body.value);
    if (!checked.ok) return json({ error: checked.error }, 400, cors);

    const { url, init } = listRequest(checked.value, env);
    let response;
    try {
      response = await fetch(url, init);
    } catch {
      return json({ error: "The list didn't answer." }, 502, cors);
    }
    if (!listTookIt(response, env)) return json({ error: "The list refused it." }, 502, cors);
    return json({ ok: true }, 200, cors);
  },
};
