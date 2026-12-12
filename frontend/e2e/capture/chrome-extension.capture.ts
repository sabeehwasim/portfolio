import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { LOCAL_URL } from "../../playwright.config";
import { launchWithExtension } from "../extension";
import { drawPointer, hover, press } from "./pointer";

// The Chrome extension's overview pictures and video, on the sample price list. `npm run capture:chrome-extension`,
// then `npm run make-mp4 -- public/media/chrome-extension/demo.webm` for the video's MP4 copy. A recording can't show
// Chromium's toolbar, so the panel opens the way a press of the toolbar button opens it.
const OUT = "public/media/chrome-extension";
const PAGE = "/chrome-extension/sample";
const PRICES = "Wholesale prices, spring 2027";
const DELIVERY = "Delivery charges";

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

const panel = (page: Page) => page.getByRole("dialog", { name: "Table Export" });
const entry = (page: Page, name: string) => panel(page).getByRole("button", { name: new RegExp(`^${name}`) });
const chosen = (page: Page) => panel(page).getByRole("heading", { level: 2 });
const status = (page: Page) => panel(page).getByRole("status");

/**
 * Every animation that ends has ended, the fonts are in, and the page has stopped scrolling. The site scrolls
 * smoothly, so the scroll that finds a table for a hovered entry runs on after the click that follows it.
 */
async function settled(page: Page) {
  await page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    );
    await document.fonts.ready;
    let last = Number.NaN;
    for (let still = 0; still < 6; ) {
      await new Promise(requestAnimationFrame);
      still = scrollY === last ? still + 1 : 0;
      last = scrollY;
    }
  });
}

/** Nothing in the panel keeps focus, so no focus ring shows. */
async function capture(page: Page, name: string) {
  await page.evaluate(() => {
    const host = document.querySelector("[data-table-export]");
    (host?.shadowRoot?.activeElement as HTMLElement | null)?.blur();
  });
  await settled(page);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

/** The middle of a table on the page. */
async function middleOf(page: Page, name: string) {
  const box = await page.getByRole("table", { name }).boundingBox();
  if (!box) throw new Error(`No ${name} table.`);
  return { x: box.x + Math.min(box.width / 2, 360), y: box.y + box.height / 2 };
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

test("screenshots", async () => {
  const extension = await launchWithExtension({ deviceScaleFactor: 1 });
  try {
    const page = await extension.context.newPage();
    await page.goto(PAGE);
    await settled(page);
    await extension.openPanel(page);
    await expect(panel(page)).toBeVisible();

    // The cover: the price table chosen, with its preview and the three ways out.
    await page.mouse.move(640, 790);
    await entry(page, PRICES).click();
    await expect(chosen(page)).toHaveText(PRICES);
    await page.mouse.move(640, 790);
    // Hovering the entry scrolled its table to the middle of the window; the cover shows the page from the top.
    await settled(page);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await capture(page, "panel");

    // Picking on the page: the delivery table outlined under the pointer.
    await panel(page).getByRole("button", { name: "Back to all tables" }).click();
    await panel(page).getByRole("button", { name: "Pick on the page" }).click();
    await expect(status(page)).toHaveText("Click a table on the page. Esc cancels.");
    await page.getByRole("table", { name: DELIVERY }).evaluate((table) => table.scrollIntoView({ block: "center" }));
    await settled(page);
    const delivery = await middleOf(page, DELIVERY);
    await page.mouse.move(delivery.x, delivery.y, { steps: 5 });
    await page.waitForTimeout(300);
    await capture(page, "pick");

    // The delivery table chosen: its merged cells filled in, in the preview.
    await page.mouse.click(delivery.x, delivery.y);
    await expect(chosen(page)).toHaveText(DELIVERY);
    await page.mouse.move(640, 790);
    await capture(page, "merged");
  } finally {
    await extension.close();
  }
});

test("video", async ({}, testInfo) => {
  const extension = await launchWithExtension({
    deviceScaleFactor: 1,
    recordVideo: { dir: testInfo.outputPath("video"), size: { width: 1280, height: 800 } },
  });
  try {
    await extension.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: LOCAL_URL });
    await extension.context.addInitScript(drawPointer);
    const page = await extension.context.newPage();
    const video = page.video();
    const pause = (ms: number) => page.waitForTimeout(ms);
    const started = Date.now();

    // The sample price list, then the panel, as a press of the toolbar button opens it.
    await page.goto(PAGE);
    await settled(page);
    await page.mouse.move(1040, 420, { steps: 10 });
    await pause(2400);
    await extension.openPanel(page);
    await expect(panel(page)).toBeVisible();
    await pause(1800);

    // Hovering a table in the list finds it on the page.
    for (const name of [DELIVERY, "Minimum order", PRICES]) {
      await hover(page, entry(page, name));
      await pause(1500);
    }

    // The price table: its preview, then a copy to paste into Sheets, then an Excel file.
    await press(page, entry(page, PRICES));
    await expect(chosen(page)).toHaveText(PRICES);
    await pause(2200);
    await press(page, panel(page).getByRole("button", { name: "Copy for Excel or Sheets" }));
    await expect(status(page)).toHaveText("Copied 11 rows");
    await pause(1700);
    const excel = page.waitForEvent("download");
    await press(page, panel(page).getByRole("button", { name: "Download Excel" }));
    await excel;
    await expect(status(page)).toHaveText("Saved wholesale-prices-spring-2027.xlsx");
    await pause(2000);

    // Back to the list, then the delivery table picked on the page itself: the outline follows the pointer.
    await press(page, panel(page).getByRole("button", { name: "Back to all tables" }));
    await pause(800);
    await press(page, panel(page).getByRole("button", { name: "Pick on the page" }));
    await expect(status(page)).toHaveText("Click a table on the page. Esc cancels.");
    const prices = await middleOf(page, PRICES);
    await page.mouse.move(prices.x, prices.y, { steps: 25 });
    await pause(1300);
    await wheel(page, await page.getByRole("table", { name: DELIVERY }).evaluate((table) => {
      const box = table.getBoundingClientRect();
      return box.top + box.height / 2 - innerHeight / 2;
    }));
    await pause(500);
    const delivery = await middleOf(page, DELIVERY);
    await page.mouse.move(delivery.x, delivery.y, { steps: 25 });
    await pause(1300);
    await page.mouse.click(delivery.x, delivery.y);
    await expect(chosen(page)).toHaveText(DELIVERY);
    await pause(2000);

    // The merged cells come out filled in: across the preview to the next-day prices, then a CSV file.
    const preview = panel(page).getByRole("region", { name: "Preview" });
    await hover(page, preview);
    for (let step = 0; step < 8; step++) {
      await page.mouse.wheel(40, 0);
      await pause(60);
    }
    await pause(1800);
    const csv = page.waitForEvent("download");
    await press(page, panel(page).getByRole("button", { name: "Download CSV" }));
    await csv;
    await expect(status(page)).toHaveText("Saved delivery-charges.csv");
    await pause(1800);

    // Closed, and the page is as it was.
    await press(page, panel(page).getByRole("button", { name: "Close Table Export" }));
    await expect(panel(page)).toBeHidden();
    await pause(2200);

    const took = Date.now() - started;
    await page.close();
    expect(took, "the video's length in ms").toBeGreaterThanOrEqual(30_000);
    expect(took, "the video's length in ms").toBeLessThanOrEqual(45_000);
    if (!video) throw new Error("The page recorded no video.");
    await video.saveAs(`${OUT}/demo.webm`);
  } finally {
    await extension.close();
  }
});
