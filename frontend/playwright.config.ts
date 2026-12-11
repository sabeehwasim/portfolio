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
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
  // A throwaway in-memory database and test-only secrets: local and CI runs never touch Neon.
  env: { DATABASE_URL: "memory://", SESSION_SECRET: "e2e-only-secret", CRON_SECRET: "e2e-cron-secret" },
};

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
  webServer: baseURL ? undefined : localServer,
});
