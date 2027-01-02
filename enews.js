// WXPN's weekly e-news, signed up for in the app: the listener's email
// address goes to the station's sign-up service (services/enews-signup, at
// VITE_ENEWS_SIGNUP_URL), which adds it to the list. Without that service the
// app opens xpn.org's own form instead (components/Newsletter.jsx).
//
//   POST VITE_ENEWS_SIGNUP_URL
//   { "email": "...", "source": "app-settings" | "app-concerts" }
//   → 2xx when the address is on its way to the list

import { ENEWS_SIGNUP_URL } from "./config.js";
import { withTimeout } from "./net.js";
import { createLocalStore } from "./storage.js";

export const ENEWS_IN_APP = Boolean(ENEWS_SIGNUP_URL);

// Enough to catch a slip of the thumb; the list itself checks the rest.
export function validEmail(text) {
  const email = String(text ?? "").trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email) ? email : "";
}

// Signed up on this phone, and when: the prompts then say so, and don't ask
// again. Nothing else about the listener is kept.
export const enewsStore = createLocalStore("xpn.enews.v1", null, (value) =>
  value && typeof value.at === "number" ? { at: value.at } : null,
);

// Sends the address. Resolves when the service took it; throws otherwise
// (offline, refused, timed out), so the form can offer xpn.org's instead.
export async function signUpForEnews(text, source, { endpoint = ENEWS_SIGNUP_URL, signal } = {}) {
  const email = validEmail(text);
  if (!email) throw new Error("invalid email");
  if (!endpoint) throw new Error("no sign-up service");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, source }),
    signal: withTimeout(signal, 12000),
  });
  if (!response.ok) throw new Error(`sign-up refused (${response.status})`);
  enewsStore.set({ at: Date.now() });
}
