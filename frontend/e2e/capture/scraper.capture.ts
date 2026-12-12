import { mkdirSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { drawPointer, hover, press } from "./pointer";

// The web scraper's overview pictures and video. `npm run capture:scraper` after `npm run build`, then
// `npm run make-mp4 -- public/media/scraper/demo.webm` for the video's MP4 copy. The capture config starts the Python
// service without SCRAPER_SITE, so every run collects from the real shop. The video goes first, while its pages are
// new to the service's in-memory cache, and each capture picks a category of its own, so every log shows requests the
// shop answered. Four runs in all, within a network's six an hour.
const OUT = "public/media/scraper";
const PAGE = "/scraper/demo";

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

const runButton = (page: Page) => page.getByRole("button", { name: "Run the scraper" });
const bookRows = (page: Page) => page.getByRole("region", { name: "Collected books" }).locator("tbody tr");
const summary = (page: Page, books: number) => page.getByText(new RegExp(`^${books} books · £`));
const progress = (page: Page) => page.getByText(/^Page \d+ of \d+ · \d+ of \d+ books · /);

/** Every animation that ends has ended, and the fonts are in. */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ).then(() => document.fonts.ready.then(() => undefined)),
  );
}

async function openPage(page: Page) {
  await page.goto(PAGE);
  await expect(runButton(page)).toBeVisible();
  await settled(page);
}

/** Scrolls the window at once (the site scrolls smoothly otherwise) so `target` starts `margin` pixels below its top. */
async function scrollTo(target: Locator, margin = 24) {
  await target.evaluate((element, gap) => {
    window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - gap, behavior: "instant" });
  }, margin);
}

/** No hover and no focus ring: the pointer waits in the corner, and nothing keeps focus. */
async function capture(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await settled(page);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

/** Scrolls the page by `distance` in wheel-sized steps the video can follow. */
async function wheel(page: Page, distance: number) {
  const step = 60 * Math.sign(distance);
  for (let moved = 0; Math.abs(moved) < Math.abs(distance); moved += step) {
    const left = distance - moved;
    await page.mouse.wheel(0, Math.abs(left) < Math.abs(step) ? left : step);
    await page.waitForTimeout(40);
  }
}

/** How far the page must scroll for `target` to start `margin` pixels below the window's top. */
const distanceTo = (target: Locator, margin = 24) =>
  target.evaluate((element, gap) => element.getBoundingClientRect().top - gap, margin);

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
  const started = Date.now();

  // The page as it opens, then Mystery, both its pages, with each book's own page opened.
  await openPage(page);
  await page.mouse.move(1100, 560);
  await pause(2000);
  const category = page.getByLabel("Category");
  await hover(page, category);
  await category.selectOption({ label: "Mystery (32 books)" });
  await pause(600);
  const pages = page.getByLabel("Pages");
  await hover(page, pages);
  await pages.selectOption("2");
  await pause(700);
  await press(page, runButton(page));
  await expect(summary(page, 32)).toBeVisible({ timeout: 40_000 });
  await page.mouse.move(1100, 560, { steps: 15 });
  await pause(1500);

  // Down to the results, a download, and on through the table.
  await wheel(page, await distanceTo(summary(page, 32)));
  await pause(900);
  await press(page, page.getByRole("button", { name: "Download Excel" }));
  await pause(1300);
  await page.mouse.move(1100, 560, { steps: 15 });
  await wheel(page, 540);
  await pause(1200);

  // Back up for a bigger run, stopped part-way: the rows that came in stay.
  await wheel(page, -(await page.evaluate(() => window.scrollY)));
  await pause(500);
  await hover(page, category);
  await category.selectOption({ label: "All books (1,000 books)" });
  await pause(500);
  await hover(page, pages);
  await pages.selectOption("5");
  await pause(600);
  await press(page, runButton(page));
  // Books arrive a few at a time, so the count can pass 24 between looks.
  await expect.poll(() => bookRows(page).count(), { timeout: 40_000 }).toBeGreaterThanOrEqual(24);
  await press(page, page.getByRole("button", { name: "Stop" }));
  await expect(page.getByText(/^Stopped after \d+ books\.$/).first()).toBeVisible();
  await page.mouse.move(1100, 560, { steps: 15 });
  await pause(1800);
  await wheel(page, await distanceTo(progress(page)));
  // Rest on the result until the video is about 38 seconds long.
  await pause(Math.max(2500, 38_000 - (Date.now() - started)));

  const took = Date.now() - started;
  await context.close();
  expect(took, "the video's length in ms").toBeGreaterThanOrEqual(30_000);
  expect(took, "the video's length in ms").toBeLessThanOrEqual(45_000);
  if (!video) throw new Error("The context recorded no video.");
  await video.saveAs(`${OUT}/demo.webm`);
});

test("screenshots", async ({ page }) => {
  // Fantasy, two pages: 40 books, each with its own page, so the run lasts long enough to catch mid-way.
  await openPage(page);
  await page.getByLabel("Category").selectOption({ label: "Fantasy (48 books)" });
  await page.getByLabel("Pages").selectOption("2");
  await runButton(page).click();
  await expect.poll(() => bookRows(page).count(), { timeout: 40_000 }).toBeGreaterThanOrEqual(12);
  await capture(page, "running");

  await expect(summary(page, 40)).toBeVisible({ timeout: 40_000 });
  await scrollTo(summary(page, 40));
  await capture(page, "done");
});

test("phone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  // Travel, one page: the choices the page starts with.
  await openPage(page);
  await runButton(page).click();
  await expect(summary(page, 11)).toBeVisible({ timeout: 40_000 });
  await scrollTo(progress(page), 16);
  await capture(page, "phone");
  await context.close();
});
