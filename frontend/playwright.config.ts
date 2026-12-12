import { defineConfig, devices } from "@playwright/test";

// With BASE_URL set (a Vercel preview), test that deployment and send the protection
// bypass header if VERCEL_BYPASS is set. Without it, start the local production build.
const baseURL = process.env.BASE_URL;
const bypass = process.env.VERCEL_BYPASS;
export const LOCAL_URL = "http://localhost:3100";

/** The local production build, which playwright.capture.config.ts starts too. */
export const localServer = {
  command: "npm run start -- -p 3100",
  url: LOCAL_URL,
  // Always a fresh server, so a run never tests an old build left running.
  reuseExistingServer: false,
  timeout: 120_000,
  // A throwaway in-memory database and test-only secrets: local and CI runs never touch Neon.
  env: { DATABASE_URL: "memory://", SESSION_SECRET: "e2e-only-secret", CRON_SECRET: "e2e-cron-secret" },
};

/** The Python service, on the port the site's /api/py rewrite points at (next.config.ts). */
export const pythonServer = {
  command: "uv run --extra dev uvicorn app.main:app --host 127.0.0.1 --port 8100",
  cwd: "../backend",
  url: "http://127.0.0.1:8100/api/py/health",
  // Always a fresh server, so a run never tests an old build left running.
  reuseExistingServer: false,
  timeout: 120_000,
  env: { DATABASE_URL: "memory://", SESSION_SECRET: "e2e-only-secret" },
};

/** Both halves of the site, as the capture runs start them: the scraper collects from the real shop. */
export const localServers = [localServer, pythonServer];

const PRACTICE_SHOP = "http://127.0.0.1:8200/";

/** A small copy of the shop (backend/tests/scraper/practice_site.py), so the e2e tests never call the real one. */
const practiceServer = {
  command: "uv run --extra dev uvicorn tests.scraper.practice_site:app --host 127.0.0.1 --port 8200",
  cwd: "../backend",
  url: `${PRACTICE_SHOP}index.html`,
  reuseExistingServer: false,
  timeout: 120_000,
};

/**
 * What the e2e tests start when BASE_URL is unset: the site with hidden projects shown, as CI builds it, and the
 * Python service with its scraper pointed at the practice copy.
 */
const e2eServers = [
  { ...localServer, env: { ...localServer.env, SHOW_HIDDEN_PROJECTS: "1" } },
  { ...pythonServer, env: { ...pythonServer.env, SCRAPER_SITE: PRACTICE_SHOP } },
  practiceServer,
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: baseURL ?? LOCAL_URL,
    extraHTTPHeaders: baseURL && bypass ? { "x-vercel-protection-bypass": bypass } : undefined,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: baseURL ? undefined : e2eServers,
});
