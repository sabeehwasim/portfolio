import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type BrowserContext, type Page, type Worker, chromium, test as base } from "@playwright/test";
import { LOCAL_URL } from "../playwright.config";

export { expect } from "@playwright/test";

const EXTENSION = path.resolve(__dirname, "../../extensions/chrome");

// The service worker's own function (extensions/chrome/background.js), called inside the worker.
declare function openPanel(tab: chrome.tabs.Tab): Promise<void>;

type LaunchOptions = NonNullable<Parameters<typeof chromium.launchPersistentContext>[1]>;

export type WithExtension = {
  context: BrowserContext;
  worker: Worker;
  /** Does what a press of the toolbar button does on `page`'s tab: opens the panel, or closes it. */
  openPanel: (page: Page) => Promise<void>;
  /** Closes Chromium and deletes the extension's copy. */
  close: () => Promise<void>;
};

/**
 * Chromium at 1280×800 on the local site, with a copy of the extension loaded. A press of its toolbar button can't be
 * automated, so `openPanel(page)` asks the service worker to do what a press does, and the copy's manifest lets the
 * extension into the local site without one. That host permission is the only difference from the extension a user
 * installs. `options` go to Chromium as they are, such as `recordVideo` for a capture.
 */
export async function launchWithExtension(options: LaunchOptions = {}): Promise<WithExtension> {
  const copy = mkdtempSync(path.join(tmpdir(), "table-export-"));
  cpSync(EXTENSION, copy, { recursive: true });
  const manifestPath = path.join(copy, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  writeFileSync(manifestPath, JSON.stringify({ ...manifest, host_permissions: [`${LOCAL_URL}/*`] }));
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    baseURL: LOCAL_URL,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${copy}`, `--load-extension=${copy}`],
    ...options,
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  return {
    context,
    worker,
    openPanel: async (page) => {
      await worker.evaluate(async (url) => {
        const [tab] = await chrome.tabs.query({ url });
        await openPanel(tab);
      }, page.url());
    },
    close: async () => {
      await context.close();
      rmSync(copy, { recursive: true, force: true });
    },
  };
}

export const test = base.extend<{ extension: WithExtension; worker: Worker; openPanel: (page: Page) => Promise<void> }>({
  extension: async ({}, provide) => {
    const extension = await launchWithExtension();
    await provide(extension);
    await extension.close();
  },
  context: async ({ extension }, provide) => provide(extension.context),
  worker: async ({ extension }, provide) => provide(extension.worker),
  openPanel: async ({ extension }, provide) => provide(extension.openPanel),
});
