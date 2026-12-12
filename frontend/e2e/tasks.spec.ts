import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Each test has a browser of its own, so each starts from the sample board. Nothing here touches the server.
// The window is tall enough to hold the whole board, so a drag never has to scroll the page.
test.use({ viewport: { width: 1280, height: 1000 } });

const PAGE = "/tasks/demo";
const SIZE_CHART = "Fix the size chart link";

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(() => {
  expect(errors, "the browser logged errors").toEqual([]);
});

async function openBoard(page: Page) {
  await page.goto(PAGE);
  await expect(page.getByRole("region", { name: "To do" })).toBeVisible();
}

const column = (page: Page, name: string) => page.getByRole("region", { name });
const titles = (page: Page, name: string) => page.getByRole("list", { name }).locator("[data-open-card]");
const card = (page: Page, title: string) => page.getByRole("listitem").filter({ has: page.getByRole("button", { name: title, exact: true }) });
const liveRegion = (page: Page) => page.locator('[id^="DndLiveRegion"]');

/** Presses on an element's centre and moves to a point in ten steps, as a hand would, then lets go. */
async function drag(page: Page, from: Locator, to: { x: number; y: number }) {
  const box = await from.boundingBox();
  if (!box) throw new Error("Nothing to drag");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

/** The centre of a column's "Add a card" button, just under its last card. */
async function atFoot(page: Page, name: string) {
  const box = await column(page, name).getByRole("button", { name: "Add a card" }).boundingBox();
  if (!box) throw new Error(`No ${name} column`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A point in a column's empty space, under its cards. */
async function belowCards(page: Page, name: string) {
  const box = await column(page, name).boundingBox();
  if (!box) throw new Error(`No ${name} column`);
  return { x: box.x + box.width / 2, y: box.y + box.height - 70 };
}

test("drag a card to another column with the mouse", async ({ page }) => {
  await openBoard(page);
  await expect(page).toHaveTitle("Team board demo | Sabeeh Wasim");
  await drag(page, card(page, SIZE_CHART), await belowCards(page, "Doing"));
  await expect(titles(page, "Doing")).toHaveText([
    "Write descriptions for the A5 planners",
    "Count stock before the holiday rush",
    SIZE_CHART,
  ]);
  await expect(column(page, "To do").getByRole("button", { name: SIZE_CHART, exact: true })).toHaveCount(0);
  await expect(liveRegion(page)).toHaveText(`Dropped ${SIZE_CHART} in Doing, position 3 of 3.`);
});

test("move a card with the keyboard", async ({ page }) => {
  await openBoard(page);
  await page.getByRole("button", { name: `Move ${SIZE_CHART}` }).focus();
  await page.keyboard.press("Space");
  await expect(liveRegion(page)).toHaveText(`Picked up ${SIZE_CHART}. It's in To do, position 4 of 4.`);
  await page.keyboard.press("ArrowRight");
  await expect(liveRegion(page)).toHaveText(/^Over Doing, position \d of 3\.$/);
  await page.keyboard.press("Space");
  await expect(liveRegion(page)).toHaveText(/^Dropped Fix the size chart link in Doing, position \d of 3\.$/);
  await expect(titles(page, "Doing")).toContainText([SIZE_CHART]);
  await expect(titles(page, "To do")).toHaveCount(3);
  // Focus comes back to the card's handle, in its new column.
  await expect(page.getByRole("button", { name: `Move ${SIZE_CHART}` })).toBeFocused();
});

test("reorder columns by dragging a column's handle", async ({ page }) => {
  await openBoard(page);
  const target = await page.getByRole("button", { name: "Move the To do column" }).boundingBox();
  if (!target) throw new Error("No To do handle");
  await drag(page, page.getByRole("button", { name: "Move the Ideas column" }), {
    x: target.x + target.width / 2 + 40,
    y: target.y + target.height / 2,
  });
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["To do", "Ideas", "Doing", "Done"]);
});

test("add, edit and delete a card, then undo the delete", async ({ page }) => {
  await openBoard(page);
  const todo = column(page, "To do");
  await todo.getByRole("button", { name: "Add a card" }).click();
  await todo.getByRole("textbox", { name: "Card title" }).fill("Order gift tags");
  await page.keyboard.press("Enter");
  await expect(titles(page, "To do").last()).toHaveText("Order gift tags");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Order gift tags", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit card" });
  await expect(dialog.getByLabel("Title")).toBeFocused();
  await dialog.getByLabel("Title").fill("Order gift tags and ribbon");
  await dialog.getByLabel("Label").selectOption({ label: "Shop" });
  await dialog.getByRole("button", { name: "Save card" }).click();
  await expect(dialog).toBeHidden();
  const edited = card(page, "Order gift tags and ribbon");
  await expect(edited).toContainText("Shop");
  await expect(page.getByRole("button", { name: "Order gift tags and ribbon", exact: true })).toBeFocused();

  // Escape closes the dialog and changes nothing.
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: SIZE_CHART, exact: true }).click();
  await dialog.getByRole("button", { name: "Delete card" }).click();
  await expect(page.getByText(`Deleted ‘${SIZE_CHART}’.`)).toBeVisible();
  await expect(column(page, "To do").getByRole("button", { name: SIZE_CHART, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(titles(page, "To do")).toContainText([SIZE_CHART]);
  await expect(page.getByRole("button", { name: SIZE_CHART, exact: true })).toBeFocused();
});

test("adds a column after the last one and brings it into view", async ({ page }) => {
  await openBoard(page);
  await page.getByRole("button", { name: "Add a column" }).click();
  await page.getByRole("textbox", { name: "Column name" }).fill("Waiting");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Ideas", "To do", "Doing", "Done", "Waiting"]);
  await expect(column(page, "Waiting")).toBeInViewport({ ratio: 1 });
});

test("a filtered board still takes drags, and hidden cards keep their places", async ({ page }) => {
  await openBoard(page);
  await page.getByLabel("Label").selectOption({ label: "Website" });
  await expect(page.getByText("Showing 4 of 12 cards")).toBeVisible();
  // Filtered, the columns are short, so the card is dropped at the foot of Doing's one showing card.
  await drag(page, card(page, SIZE_CHART), await atFoot(page, "Doing"));
  await expect(titles(page, "Doing")).toHaveText(["Write descriptions for the A5 planners", SIZE_CHART]);

  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(titles(page, "Doing")).toHaveText([
    "Write descriptions for the A5 planners",
    "Count stock before the holiday rush",
    SIZE_CHART,
  ]);
  await expect(titles(page, "To do")).toHaveText([
    "Reorder kraft mailers from Northbeam",
    "Photograph the spring notebooks",
    "Answer Fernhill Books' wholesale enquiry",
  ]);
});

test("the board survives a reload", async ({ page }) => {
  await openBoard(page);
  const ideas = column(page, "Ideas");
  await ideas.getByRole("button", { name: "Add a card" }).click();
  await ideas.getByRole("textbox", { name: "Card title" }).fill("A loyalty card for regulars");
  await page.keyboard.press("Enter");
  await expect(titles(page, "Ideas").last()).toHaveText("A loyalty card for regulars");
  await page.reload();
  await expect(titles(page, "Ideas").last()).toHaveText("A loyalty card for regulars");
});

test("a second tab follows along", async ({ page, context }) => {
  await openBoard(page);
  const other = await context.newPage();
  await openBoard(other);
  await drag(page, card(page, SIZE_CHART), await belowCards(page, "Done"));
  await expect(titles(page, "Done").last()).toHaveText(SIZE_CHART);
  await expect(titles(other, "Done").last()).toHaveText(SIZE_CHART);
  await expect(titles(other, "To do")).toHaveCount(3);
});

test("fits a 360 px screen, with only the board scrolling sideways", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openBoard(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const scroller = page.locator("[data-board]");
  const scrolled = await scroller.evaluate((element) => {
    const wide = element.scrollWidth > element.clientWidth;
    element.scrollLeft = 300;
    return wide && element.scrollLeft > 0;
  });
  expect(scrolled).toBe(true);
});
