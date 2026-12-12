import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { drawPointer, press } from "./pointer";

// The invoice converter's overview pictures and video, and its card on the home page. `npm run capture:invoices`, then
// `npm run make-mp4 -- public/media/invoices/demo.webm` for the video's MP4 copy.
const OUT = "public/media/invoices";
const FIXTURES = path.resolve(__dirname, "../../../backend/tests/fixtures");
const SAMPLES_SUMMARY = "6 invoices: 5 read, 1 to check";

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

/** Nothing still being read, and the fonts in. */
async function settled(page: Page) {
  await expect(page.getByText(/^Reading \d+ invoices?…$/)).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

async function capture(page: Page, name: string) {
  await settled(page);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

/** Scrolls so `target` sits near the top of the window. */
async function toTop(page: Page, target: Locator, gap = 24) {
  await target.evaluate((el, space) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - space), gap);
}

async function useSamples(page: Page) {
  await page.getByRole("button", { name: "Use the 6 sample invoices" }).click();
  await expect(page.getByRole("heading", { name: SAMPLES_SUMMARY })).toBeVisible({ timeout: 30_000 });
}

test("screenshots", async ({ page }) => {
  await page.goto("/invoices/demo");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The pointer waits in the corner, so no hover state shows.
  await page.mouse.move(0, 0);
  await capture(page, "ready");

  await useSamples(page);
  await page.mouse.move(0, 0);
  // The results' own focus ring is for keyboard users arriving there; a picture of the page doesn't need it.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await capture(page, "results");

  const table = page.getByRole("table", { name: "Invoices" });
  await table.getByRole("button", { name: "Show lines for harbor-pine-hp-88241.pdf" }).click();
  await expect(table.getByText("Lines, tax and fees come to $292.99; the invoice says $302.99.")).toBeVisible();
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await toTop(page, page.getByRole("heading", { name: SAMPLES_SUMMARY }));
  await capture(page, "invoice-open");
});

test("phone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto("/invoices/demo");
  await useSamples(page);
  const cards = page.getByRole("list", { name: "Invoices" });
  await cards.getByRole("button", { name: "Show lines for northbeam-nb-24117.pdf" }).click();
  await expect(cards.getByRole("region", { name: "Lines of northbeam-nb-24117.pdf" })).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await toTop(page, page.getByRole("heading", { name: SAMPLES_SUMMARY }), 16);
  await capture(page, "phone");
  await context.close();
});

test("video", async ({ browser, baseURL }, testInfo) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    recordVideo: { dir: testInfo.outputPath("video"), size: { width: 1280, height: 800 } },
  });
  await context.addInitScript(drawPointer);
  const page = await context.newPage();
  const video = page.video();
  const pause = (ms: number) => page.waitForTimeout(ms);
  const table = page.getByRole("table", { name: "Invoices" });
  const started = Date.now();

  // Ready, then the six samples.
  await page.goto("/invoices/demo");
  await settled(page);
  await page.mouse.move(820, 620);
  await pause(3000);
  await press(page, page.getByRole("button", { name: "Use the 6 sample invoices" }));
  await expect(page.getByRole("heading", { name: SAMPLES_SUMMARY })).toBeVisible({ timeout: 30_000 });
  await settled(page);
  await pause(3600);

  // The one that doesn't add up: its note says by how much.
  await press(page, table.getByRole("button", { name: "Show lines for harbor-pine-hp-88241.pdf" }));
  await expect(table.getByText("Lines, tax and fees come to $292.99; the invoice says $302.99.")).toBeVisible();
  await pause(1000);
  await page.mouse.wheel(0, 360);
  await pause(4200);
  await press(page, table.getByRole("button", { name: "Hide lines for harbor-pine-hp-88241.pdf" }));
  await pause(800);
  await page.mouse.wheel(0, -360);
  await pause(1200);

  // A packaging invoice's lines, read in full.
  await press(page, table.getByRole("button", { name: "Show lines for northbeam-nb-24117.pdf" }));
  await expect(table.getByRole("table", { name: "Lines of northbeam-nb-24117.pdf" })).toBeVisible();
  await pause(4000);

  // The workbook, then another batch.
  const download = page.waitForEvent("download");
  await press(page, page.getByRole("button", { name: "Download Excel" }));
  await download;
  await pause(2200);
  await press(page, page.getByRole("button", { name: "Start over" }));
  await pause(2000);

  // An invoice from a supplier with no rules yet: its number, date and total are still read.
  const chooser = page.waitForEvent("filechooser");
  await press(page, page.getByText("Choose PDF files"));
  await (await chooser).setFiles(path.join(FIXTURES, "other-labelled.pdf"));
  await expect(page.getByRole("heading", { name: "1 invoice: 1 partly read" })).toBeVisible({ timeout: 30_000 });
  await settled(page);
  await pause(2600);
  await press(page, table.getByRole("button", { name: "Show notes for other-labelled.pdf" }));
  await pause(4600);

  const took = Date.now() - started;
  await context.close();
  expect(took, "the video's length in ms").toBeGreaterThanOrEqual(30_000);
  expect(took, "the video's length in ms").toBeLessThanOrEqual(60_000);
  if (!video) throw new Error("The context recorded no video.");
  await video.saveAs(`${OUT}/demo.webm`);
});
