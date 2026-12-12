import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type BrowserContext, type Page, type Worker, chromium, test as base } from "@playwright/test";
import { LOCAL_URL } from "../playwright.config";

export { expect } from "@playwright/test";

const EXTENSION = path.resolve(__dirname, "../../extensions/chrome");

// The service worker's own function (extensions/chrome/background.js), called inside the worker.
declare function openPanel(tab: chrome.tabs.Tab): Promise<void>;

/**
 * Chromium with the extension loaded. A press of its toolbar button can't be automated, so `openPanel(page)` asks the
 * service worker to do what a press does, and the test copy of the manifest lets the extension into the local site
 * without one. That host permission is the only difference from the extension a user installs.
 */
export const test = base.extend<{ worker: Worker; openPanel: (page: Page) => Promise<void> }>({
  context: async ({}, provide) => {
    const copy = mkdtempSync(path.join(tmpdir(), "table-export-"));
    cpSync(EXTENSION, copy, { recursive: true });
    const manifestPath = path.join(copy, "manifest.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, host_permissions: [`${LOCAL_URL}/*`] }));
    const context: BrowserContext = await chromium.launchPersistentContext("", {
      channel: "chromium",
      baseURL: LOCAL_URL,
      viewport: { width: 1280, height: 800 },
      args: [`--disable-extensions-except=${copy}`, `--load-extension=${copy}`],
    });
    await provide(context);
    await context.close();
    rmSync(copy, { recursive: true, force: true });
  },
  worker: async ({ context }, provide) => {
    await provide(context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker")));
  },
  openPanel: async ({ worker }, provide) => {
    await provide(async (page: Page) => {
      await worker.evaluate(async (url) => {
        const [tab] = await chrome.tabs.query({ url });
        await openPanel(tab);
      }, page.url());
    });
  },
});
