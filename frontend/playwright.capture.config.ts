import { defineConfig, devices } from "@playwright/test";
import { LOCAL_URL, localServers } from "./playwright.config";

/**
 * Captures the dashboard's screenshots and demo video into public/media/dashboard: `npm run capture:dashboard`
 * after `npm run build`. Same local server as the e2e tests, at a fixed 1280×800 so every capture matches.
 */
export default defineConfig({
  testDir: "./e2e/capture",
  testMatch: /\.capture\.ts$/,
  workers: 1,
  // The video runs for 30 to 60 seconds on purpose.
  timeout: 120_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: LOCAL_URL,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  },
  webServer: localServers,
});
