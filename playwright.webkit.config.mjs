// The high-risk phone navigation and rendering regressions run in WebKit too.
// This is the same engine as iOS Safari, with a simulated iPhone viewport;
// real-device audio and native permission checks remain separate.
import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config.mjs";

const serve = "npx vite preview --host 127.0.0.1 --port 4175 --strictPort";
export default defineConfig({
  ...base,
  timeout: 120000,
  testMatch: ["visual-navigation.spec.mjs", "mobile-polish.spec.mjs"],
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:4175",
    launchOptions: {},
  },
  webServer: {
    ...base.webServer,
    command: process.env.WXPN_REUSE_BUILD ? serve : `npx vite build --logLevel error && ${serve}`,
    url: "http://127.0.0.1:4175",
  },
  projects: [{ name: "webkit-phone", use: { ...devices["iPhone 13"], browserName: "webkit" } }],
});
