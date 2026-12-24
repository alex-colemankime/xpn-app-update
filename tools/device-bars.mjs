// What a phone or tablet adds to the app in a picture: which platform it is,
// the room its own bars take, and those bars, drawn. For capture-screens.mjs,
// which photographs the app in a browser. Sizes are in points.

const text = (x, y, size, words, anchor = "start") =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" style="font-size: ${size}px; font-weight: 600">${words}</text>`;
// Apple's signs for signal, Wi-Fi and battery, where a 402-point iPhone has them.
const SIGNAL = `<path d="M278.7 36v2M284.4 33.6v4.4M290.1 30.8v7.2M295.8 27.8v10.2" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" />`;
const WIFI_AND_BATTERY = `<path d="M307 30.9a12 12 0 0 1 17 0M310.2 34.3a7.5 7.5 0 0 1 10.6 0" fill="none" stroke="currentColor" stroke-width="2.6" />
  <path d="M315.5 39.6l-2.9-3a4.1 4.1 0 0 1 5.8 0z" />
  <rect x="333" y="25.6" width="26.6" height="13.4" rx="4" />
  <path d="M361 30.1c1 .4 1.6 1.2 1.6 2.2s-.6 1.8-1.6 2.2z" />`;

export const DEVICES = {
  // An iPhone 18 Pro, or a wider one, which spreads the three parts.
  iphone: {
    platform: "ios",
    top: 62,
    bottom: 34,
    draw: ({ width, time }) => {
      const wider = width - 402;
      return `${text(81 + wider / 4, 39, 18.5, time, "middle")}
        <rect x="${153.5 + wider / 2}" y="14" width="95" height="36.5" rx="18.25" fill="#000" />
        <g transform="translate(${(wider * 3) / 4})">${SIGNAL}${WIFI_AND_BATTERY}</g>`;
    },
  },
  ipad: {
    platform: "ios",
    top: 32,
    bottom: 20,
    draw: ({ width, time, date }) => `${text(24, 22, 14, `${time}&#8195;${date}`)}
      <g transform="translate(${width - 24 - 363 * 0.8} -9) scale(0.8)">${WIFI_AND_BATTERY}</g>`,
  },
  // Android 15, its camera in the middle and the gesture bar at the bottom.
  android: {
    platform: "android",
    top: 40,
    bottom: 20,
    draw: ({ width, height, time }) => `${text(28, 26, 15, time)}
      <circle cx="${width / 2}" cy="20" r="10" fill="#000" />
      <g transform="translate(${width - 80} 12)">
        <path d="M8.5 15.5 0 5a12.5 12.5 0 0 1 17 0z" />
        <path d="M22 15.5h14.5V1z" />
        <path d="M42 3.5a1 1 0 0 1 1-1h2V1h3v1.5h2a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1z" />
      </g>
      <rect x="${width / 2 - 54}" y="${height - 12}" width="108" height="4" rx="2" />`,
  },
};

// Before the page loads: Capacitor is told which platform it is on, unless
// the picture is of the app in a browser (its plugins answer as they do in
// one), and the page keeps clear of the bars. Two plugins answer as a phone
// does: the bars' (what color the app asks for the clock is kept) and
// notifications', whose listener allowed them and which keeps all it's given.
export const runAs = (page, { platform, top, bottom }, native = true) =>
  page.addInitScript(
    ({ platform, top, bottom, native }) => {
      if (native) {
        const pending = new Map();
        const phone = {
          SystemBars: { setStyle: ({ style }) => void (globalThis.clockStyle = style) },
          LocalNotifications: {
            checkPermissions: () => ({ display: "granted" }),
            requestPermissions: () => ({ display: "granted" }),
            schedule: ({ notifications }) => notifications.forEach((n) => pending.set(n.id, n)),
            cancel: ({ notifications }) => notifications.forEach((n) => pending.delete(n.id)),
            getPending: () => ({ notifications: [...pending.values()] }),
          },
        };
        globalThis.CapacitorCustomPlatform = { name: platform, plugins: {} };
        globalThis.Capacitor = {
          PluginHeaders: Object.entries(phone).map(([name, methods]) => ({
            name,
            methods: Object.keys(methods).map((method) => ({ name: method, rtype: "promise" })),
          })),
          nativePromise: async (plugin, method, options) => phone[plugin][method](options),
        };
      }
      globalThis.document.addEventListener("DOMContentLoaded", () => {
        const { style } = globalThis.document.documentElement;
        style.setProperty("--safe-area-inset-top", `${top}px`);
        style.setProperty("--safe-area-inset-bottom", `${bottom}px`);
      });
    },
    { platform, top, bottom, native },
  );

// Just before the picture: the bars, over whatever is open, at the time the
// page is told it is.
export async function drawBars(page, { draw }) {
  const now = await page.evaluate(() => {
    const words = (options) => new Date().toLocaleString("en-US", options);
    return {
      width: globalThis.innerWidth,
      height: globalThis.innerHeight,
      time: words({ hour: "numeric", minute: "2-digit" }).split(/\s/)[0],
      date: words({ weekday: "short", month: "short", day: "numeric" }).replace(",", ""),
    };
  });
  await page.evaluate(
    ({ svg, width, height }) => {
      const { document, clockStyle } = globalThis;
      const { theme } = document.documentElement.dataset;
      const bars = document.createElement("div");
      bars.popover = "manual";
      bars.style.cssText = `inset: 0; margin: 0; padding: 0; border: 0; background: none;
        overflow: hidden; color: ${(clockStyle || theme).toLowerCase() === "dark" ? "#fff" : "#000"}`;
      bars.innerHTML = `<svg width="${width}" height="${height}" fill="currentColor" style="display: block">${svg}</svg>`;
      document.body.append(bars);
      bars.showPopover();
    },
    { svg: draw(now), ...now },
  );
}
