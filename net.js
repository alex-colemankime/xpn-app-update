import { Capacitor, CapacitorHttp } from "@capacitor/core";

// Keep requests bounded on older web views too. A caller's cancellation
// always wins, including when it was already cancelled before the request.
export function withTimeout(signal, ms = 10000) {
  if (signal?.aborted) return signal;
  // The one place AbortSignal.timeout may be used: only where it exists.
  /* eslint-disable no-restricted-properties */
  if (typeof AbortSignal !== "undefined" && AbortSignal.any && AbortSignal.timeout) {
    const timeout = AbortSignal.timeout(ms);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }
  /* eslint-enable no-restricted-properties */
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  const timer = setTimeout(
    () => controller.abort(new DOMException("Request timed out", "TimeoutError")),
    ms,
  );
  // Node tests should not be kept alive solely by a request deadline.
  timer.unref?.();
  signal?.addEventListener("abort", cancel, { once: true });
  controller.signal.addEventListener(
    "abort",
    () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    },
    { once: true },
  );
  return controller.signal;
}

// Reads from another site, answering as fetch does (ok, status, text, json).
// In the phone apps the phone asks, not the web view: a web view may read only
// the sites that allow the app's own address, and xpn.org doesn't allow the
// iPhone app's ("capacitor://localhost").
export async function siteFetch(url, signal, ms = 12000) {
  if (signal?.aborted) throw signal.reason;
  if (!Capacitor.isNativePlatform()) return fetch(url, { signal: withTimeout(signal, ms) });
  const { status, data } = await CapacitorHttp.get({
    url,
    responseType: "text",
    connectTimeout: ms,
    readTimeout: ms,
  });
  if (signal?.aborted) throw signal.reason;
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => String(data ?? ""),
    // The phone hands JSON over already read.
    json: async () => (typeof data === "string" ? JSON.parse(data) : data),
  };
}
