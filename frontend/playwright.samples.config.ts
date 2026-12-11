import { defineConfig, devices } from "@playwright/test";

/**
 * Prints the invoice demo's sample PDFs and the backend's test PDFs with Chromium: `npm run samples:invoices`.
 * No server is needed; the generator only renders HTML it writes itself.
 */
export default defineConfig({
  testDir: "./e2e/samples",
  testMatch: /\.samples\.ts$/,
  workers: 1,
  timeout: 120_000,
  reporter: "list",
  use: { ...devices["Desktop Chrome"] },
});
