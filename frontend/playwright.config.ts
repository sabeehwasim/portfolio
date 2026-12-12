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

/** Both halves of the site, as the e2e and capture runs start them when BASE_URL is unset. */
export const localServers = [localServer, pythonServer];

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
  webServer: baseURL ? undefined : localServers,
});
