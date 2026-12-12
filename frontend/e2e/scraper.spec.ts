import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Locally the scraper collects from a small copy of the shop (backend/tests/scraper/practice_site.py), where Travel
// has 11 books as the real one does and the fifth book on All books' first page takes 3 seconds to answer. On a
// preview it collects from the real shop, so two tests run it there: a network gets 6 runs an hour.
const onPreview = !!process.env.BASE_URL;
const RUN = "**/api/py/scraper/run";
const SHOP = "https://books.toscrape.com/";

test.describe.configure({ timeout: 60_000 });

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

const runButton = (page: Page) => page.getByRole("button", { name: "Run the scraper" });
const booksFrame = (page: Page) => page.getByRole("region", { name: "Collected books" });
const bookRows = (page: Page) => booksFrame(page).locator("tbody tr");
const requests = (page: Page) => page.getByRole("list", { name: "Requests" });
// Within main: Next.js keeps a route announcer of its own outside it.
const status = (page: Page) => page.getByRole("main").getByRole("status");

/** A book as the service sends it, with a title long enough to need the table's width. */
function cannedBook(n: number) {
  return {
    title: `A Long Walk Through Every Market Town in the North, Volume ${n}`,
    url: `${SHOP}catalogue/a-long-walk-through-every-market-town-in-the-north-volume-${n}_${n}/index.html`,
    price: 10 + n,
    rating: 1 + (n % 5),
    inStock: true,
    stock: n,
    upc: `a897fe39b1053${String(n).padStart(3, "0")}`,
    category: "Travel",
  };
}

/** Answers the next run with these events, as the service streams them. */
async function cannedRun(page: Page, events: object[]) {
  await page.route(RUN, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/x-ndjson",
      body: events.map((event) => `${JSON.stringify(event)}\n`).join(""),
    }),
  );
}

test("a run fills the table in listing order", async ({ page }) => {
  await page.goto("/scraper/demo");
  await expect(page).toHaveTitle("Web scraper demo | Sabeeh Wasim");
  // Travel, one page, each book's page opened: the choices the page starts with.
  await runButton(page).click();

  await expect(page.getByText(/^11 books · £/)).toBeVisible({ timeout: 30_000 });
  await expect(status(page)).toHaveText(/^Done: 11 books, £/);
  await expect(page.getByText(/^Page 1 of 1 · 11 of 11 books · \d+\.\d s$/)).toBeVisible();
  expect(await bookRows(page).locator("td:first-child").allTextContents()).toEqual(
    Array.from({ length: 11 }, (_, i) => String(i + 1)),
  );
  // Each book's own page was asked for and answered (from the shop, or from the page cache an earlier run filled).
  const bookRequest = requests(page).getByRole("listitem").filter({ hasText: "/catalogue/" }).first();
  await expect(bookRequest).toContainText("200");
  await expect(bookRows(page).first().getByRole("link")).toHaveAttribute("target", "_blank");
  await expect(runButton(page)).toBeEnabled();
});

test("Stop keeps the rows that arrived", async ({ page }) => {
  test.skip(onPreview, "Stops at the practice copy's slow book, which the real shop doesn't have");
  await page.goto("/scraper/demo");
  await page.getByLabel("Category").selectOption("all");
  await runButton(page).click();

  await expect(bookRows(page)).toHaveCount(4, { timeout: 30_000 });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(status(page)).toHaveText("Stopped after 4 books.");
  await expect(page.getByText("Stopped after 4 books.").first()).toBeVisible();
  await expect(bookRows(page)).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Download Excel" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download CSV" })).toBeVisible();
  await expect(runButton(page)).toBeEnabled();
  await expect(page.getByLabel("Category")).toBeEnabled();
});

test("downloads are named for the category and the day", async ({ page }) => {
  await page.goto("/scraper/demo");
  await runButton(page).click();
  const excel = page.getByRole("button", { name: "Download Excel" });
  await expect(excel).toBeVisible({ timeout: 30_000 });

  const [workbook] = await Promise.all([page.waitForEvent("download"), excel.click()]);
  expect(workbook.suggestedFilename()).toMatch(/^books-travel_2-\d{4}-\d{2}-\d{2}\.xlsx$/);
  expect((await readFile(await workbook.path())).subarray(0, 2).toString("latin1")).toBe("PK");

  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download CSV" }).click(),
  ]);
  expect(csv.suggestedFilename()).toMatch(/^books-travel_2-\d{4}-\d{2}-\d{2}\.csv$/);
  const text = await readFile(await csv.path(), "utf8");
  // The byte order mark tells Excel the file is UTF-8, so "£" opens as "£".
  expect(text.startsWith("﻿")).toBe(true);
  expect(text.trim().split(/\r?\n/)).toHaveLength(12);
});

test("a saved copy shows its note", async ({ page }) => {
  const note = "The shop didn't answer for page 1, so a copy saved 3 hours ago was used.";
  const listing = "/catalogue/category/books/travel_2/index.html";
  await cannedRun(page, [
    { type: "page", page: 1, pages: 1, path: listing, status: 503, books: 2, from: "saved", age: 180, loaded: true },
    { type: "note", message: note },
    ...[1, 2].map((n) => ({
      type: "book",
      index: n,
      book: cannedBook(n),
      from: "saved",
      path: new URL(cannedBook(n).url).pathname,
      status: 503,
      age: 180,
      loaded: true,
    })),
    { type: "done", books: 2, seconds: 1.2, fromSite: 0, fromCache: 0, saved: 2, stopped: false, reason: "complete" },
  ]);
  await page.goto("/scraper/demo");
  await runButton(page).click();

  await expect(page.getByText("2 books · £11.00 to £12.00 · 2 in stock · 2 from a saved copy")).toBeVisible();
  await expect(requests(page).getByRole("listitem").filter({ hasText: listing })).toContainText(
    "2 books, copy saved 3 hours ago",
  );
  await expect(requests(page)).toContainText(note);
});

test("fits a 360 px screen, with only the table scrolling sideways", async ({ page }) => {
  const books = Array.from({ length: 11 }, (_, i) => i + 1);
  await cannedRun(page, [
    {
      type: "page",
      page: 1,
      pages: 1,
      path: "/catalogue/category/books/travel_2/index.html",
      status: 200,
      books: 11,
      from: "site",
      age: null,
      loaded: true,
    },
    ...books.map((n) => ({
      type: "book",
      index: n,
      book: cannedBook(n),
      from: "site",
      path: new URL(cannedBook(n).url).pathname,
      status: 200,
      age: null,
      loaded: true,
    })),
    { type: "done", books: 11, seconds: 2.4, fromSite: 11, fromCache: 0, saved: 0, stopped: false, reason: "complete" },
  ]);
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/scraper/demo");
  expect(await pageWidth()).toBeLessThanOrEqual(360);

  await runButton(page).click();
  await expect(bookRows(page)).toHaveCount(11);
  await expect(page.getByRole("button", { name: "Download CSV" })).toBeVisible();
  // A phone shows the latest 4 requests, so the table isn't pushed a screen away.
  await expect(requests(page).getByRole("listitem").filter({ visible: true })).toHaveCount(4);
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  const frame = await booksFrame(page).evaluate((el) => ({ scroll: el.scrollWidth, width: el.clientWidth }));
  expect(frame.scroll).toBeGreaterThan(frame.width);
});
