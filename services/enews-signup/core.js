// The rules of the e-news sign-up service (worker.js): what the app may send,
// which origins may send it, and the request that goes on to the list.

// The phone apps' own origins (Capacitor's iOS and Android web views).
export const APP_ORIGINS = ["capacitor://localhost", "https://localhost"];
// An address and where in the app it came from: well under this.
export const MAX_BODY_BYTES = 1024;
// Where in the app a sign-up may come from (enews.js).
export const SOURCES = ["app-settings", "app-concerts"];

export const allowedOrigins = (env = {}) =>
  env.ALLOWED_ORIGINS
    ? String(env.ALLOWED_ORIGINS)
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : APP_ORIGINS;

// CORS for an allowed origin; {} with no Origin (not a browser); null for any
// other origin, which is refused.
export function corsHeaders(origin, allowed = APP_ORIGINS) {
  if (!origin) return {};
  if (!allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

// The same check as the app's (enews.js validEmail).
export function validEmail(text) {
  const email = String(text ?? "").trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email) ? email : "";
}

// The app's request, checked: { ok, value: { email, source } } or { ok: false, error }.
export function validateSignup(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Send an email address." };
  }
  const email = validEmail(body.email);
  if (!email) return { ok: false, error: "That email address doesn't look right." };
  const source = SOURCES.includes(body.source) ? body.source : "app";
  return { ok: true, value: { email, source } };
}

// The form post the list takes (a Pardot form handler, or any list's form
// endpoint): its field names are settings, since each list names them itself.
//   EMAIL_FIELD    default "email"
//   CONSENT_FIELD  the consent question's field, when the list asks one
//   CONSENT_VALUE  its answer (default "Yes"): the app's line above the key
//                  says that signing up is agreeing to get email from WXPN
//   SOURCE_FIELD   a field for where in the app it came from, when the list has one
export function listRequest({ email, source }, env = {}) {
  const form = new URLSearchParams();
  form.set(env.EMAIL_FIELD || "email", email);
  if (env.CONSENT_FIELD) form.set(env.CONSENT_FIELD, env.CONSENT_VALUE || "Yes");
  if (env.SOURCE_FIELD) form.set(env.SOURCE_FIELD, source);
  return {
    url: env.LIST_URL,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      redirect: "manual",
    },
  };
}

// Whether the list took it. A Pardot form handler answers with a redirect to
// its success or its error page, so a redirect counts as taken unless its
// address holds ERROR_MATCH (a part of the error page's address).
export function listTookIt(response, env = {}) {
  const { status } = response;
  if (status >= 200 && status < 300) return true;
  if (status >= 300 && status < 400) {
    const location = response.headers?.get?.("Location") || "";
    return !(env.ERROR_MATCH && location.includes(env.ERROR_MATCH));
  }
  return false;
}
