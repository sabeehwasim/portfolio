import { mkdirSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { drawPointer, hover, press } from "./pointer";

// The team board's overview pictures and video, and its card on the home page. `npm run capture:tasks`, then
// `npm run make-mp4 -- public/media/tasks/demo.webm` for the video's MP4 copy. The board lives in each browser's own
// storage, so every capture starts from the sample board, with due dates counted from the day it runs.
const OUT = "public/media/tasks";
const PAGE = "/tasks/demo";
const SIZE_CHART = "Fix the size chart link";
const NEW_CARD = "Order gift tags for the holidays";

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

const column = (page: Page, name: string) => page.getByRole("region", { name });
const cardButton = (page: Page, title: string) => page.getByRole("button", { name: title, exact: true });
const card = (page: Page, title: string) => page.getByRole("listitem").filter({ has: cardButton(page, title) });
const titles = (page: Page, name: string) => page.getByRole("list", { name }).locator("[data-open-card]");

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

async function openBoard(page: Page) {
  await page.goto(PAGE);
  await expect(column(page, "To do")).toBeVisible();
  await settled(page);
}

/** No hover and no focus ring: the pointer waits in the corner, and nothing keeps focus. */
async function capture(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await settled(page);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

test("screenshots", async ({ page }) => {
  await openBoard(page);
  await capture(page, "board");

  await cardButton(page, SIZE_CHART).click();
  await expect(page.getByRole("dialog", { name: "Edit card" })).toBeVisible();
  await capture(page, "card-open");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Edit card" })).toBeHidden();

  await page.getByRole("combobox", { name: "Person" }).selectOption({ label: "Priya Nair" });
  await expect(page.getByRole("status").filter({ hasText: /^Showing \d+ of 12 cards$/ })).toBeVisible();
  await capture(page, "filtered");
});

test("phone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await openBoard(page);
  await capture(page, "phone");
  await context.close();
});

type Point = { x: number; y: number };

/**
 * Presses on `from`, carries it to `to` at a hand's pace, rests a moment, and lets go. Both points stay out of the
 * window's bottom fifth, where the board would start scrolling the page under the card.
 */
async function drag(page: Page, from: Locator, to: Point) {
  const box = await from.boundingBox();
  if (!box) throw new Error("Nothing to drag.");
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(start.x, start.y, { steps: 20 });
  await page.waitForTimeout(300);
  await page.mouse.down();
  const steps = 40;
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    await page.mouse.move(start.x + (to.x - start.x) * eased, start.y + (to.y - start.y) * eased);
    await page.waitForTimeout(15);
  }
  await page.waitForTimeout(400);
  await page.mouse.up();
}

/** The centre of a column's "Add a card" button, just under its last card. */
async function atFoot(page: Page, name: string): Promise<Point> {
  const box = await column(page, name).getByRole("button", { name: "Add a card" }).boundingBox();
  if (!box) throw new Error(`No ${name} column.`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A local date `days` from today as `YYYY-MM-DD`, the way the board's date field takes it. */
function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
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

  // The sample board, then the page moves down so the whole board is in view.
  await openBoard(page);
  await page.mouse.move(1180, 560);
  await pause(2200);
  await wheel(page, await page.getByRole("heading", { level: 1 }).evaluate((el) => el.getBoundingClientRect().top - 24));
  await pause(700);

  // A card dragged to the next column, then a column dragged to the far end.
  const photograph = "Photograph the spring notebooks";
  await drag(page, card(page, photograph), await atFoot(page, "Doing"));
  await expect(titles(page, "Doing").last()).toHaveText(photograph);
  await pause(1200);
  const doneHandle = await page.getByRole("button", { name: "Move the Done column" }).boundingBox();
  if (!doneHandle) throw new Error("No Done handle.");
  await drag(page, page.getByRole("button", { name: "Move the Ideas column" }), {
    x: doneHandle.x + doneHandle.width / 2 + 60,
    y: doneHandle.y + doneHandle.height / 2,
  });
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["To do", "Doing", "Done", "Ideas"]);
  await pause(1200);

  // A new card, then its details.
  const todo = column(page, "To do");
  await press(page, todo.getByRole("button", { name: "Add a card" }));
  await todo.getByRole("textbox", { name: "Card title" }).pressSequentially(NEW_CARD, { delay: 45 });
  await pause(300);
  await page.keyboard.press("Enter");
  await expect(titles(page, "To do").last()).toHaveText(NEW_CARD);
  await page.keyboard.press("Escape");
  await pause(700);
  await press(page, cardButton(page, NEW_CARD));
  const dialog = page.getByRole("dialog", { name: "Edit card" });
  await expect(dialog).toBeVisible();
  await pause(600);
  for (const [field, option] of [
    ["Label", "Shop"],
    ["Person", "Leo Alvarez"],
  ] as const) {
    const select = dialog.getByLabel(field);
    await hover(page, select);
    await select.selectOption({ label: option });
    await pause(500);
  }
  const due = dialog.getByLabel("Due date");
  await hover(page, due);
  await due.fill(daysFromToday(3));
  await pause(700);
  await press(page, dialog.getByRole("button", { name: "Save card" }));
  await expect(dialog).toBeHidden();
  await expect(card(page, NEW_CARD)).toContainText("Shop");
  await pause(1600);

  // Back up to the filters, then only Priya's cards, then everyone's again. (A filtered board is shorter than the
  // window, so filtering lower down would jolt the page back to the top.)
  await page.mouse.move(1180, 560, { steps: 15 });
  await wheel(page, -(await page.evaluate(() => window.scrollY)));
  await pause(500);
  const person = page.getByRole("combobox", { name: "Person" });
  await hover(page, person);
  await person.selectOption({ label: "Priya Nair" });
  await expect(page.getByRole("status").filter({ hasText: /^Showing \d+ of 13 cards$/ })).toBeVisible();
  await pause(2400);
  await press(page, page.getByRole("button", { name: "Clear filters" }));
  await pause(1000);

  // The same move from the keyboard: Tab reaches the card's handle, Space picks the card up, an arrow key carries
  // it, and Space puts it down.
  const reorder = "Reorder kraft mailers from Northbeam";
  await page.mouse.move(1180, 560, { steps: 15 });
  await cardButton(page, reorder).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: `Move ${reorder}` })).toBeFocused();
  await pause(900);
  await page.keyboard.press("Space");
  await pause(900);
  await page.keyboard.press("ArrowRight");
  await pause(1100);
  await page.keyboard.press("Space");
  await expect(titles(page, "Doing")).toContainText([reorder]);
  await pause(1500);

  // A reload: the board is just as it was left.
  await page.reload();
  await expect(titles(page, "To do").last()).toHaveText(NEW_CARD);
  await settled(page);
  await pause(3200);

  const took = Date.now() - started;
  await context.close();
  expect(took, "the video's length in ms").toBeGreaterThanOrEqual(30_000);
  expect(took, "the video's length in ms").toBeLessThanOrEqual(45_000);
  if (!video) throw new Error("The context recorded no video.");
  await video.saveAs(`${OUT}/demo.webm`);
});
