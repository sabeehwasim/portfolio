import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Five of these tests convert once each, so a preview run spends 5 of the hour's 20 conversions.
const FIXTURES = path.resolve(__dirname, "../../backend/tests/fixtures");
const SAMPLES = path.resolve(__dirname, "../public/downloads/invoices");
const SAMPLES_SUMMARY = "6 invoices: 5 read, 1 to check";

// A cold Python service can take up to 15 seconds on its first conversion.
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

const invoicesTable = (page: Page) => page.getByRole("table", { name: "Invoices" });
const fileButton = (page: Page) => page.getByLabel("Choose PDF files");

async function useSamples(page: Page) {
  await page.getByRole("button", { name: "Use the 6 sample invoices" }).click();
  await expect(page.getByRole("heading", { name: SAMPLES_SUMMARY })).toBeVisible({ timeout: 30_000 });
}

test("the sample invoices convert, flag the planted mistake and download as a workbook", async ({ page }) => {
  await page.goto("/invoices/demo");
  await expect(page).toHaveTitle("Invoice converter demo | Sabeeh Wasim");
  await useSamples(page);
  const table = invoicesTable(page);
  await expect(table.getByRole("row").filter({ hasText: "harbor-pine-hp-88241.pdf" })).toContainText("Check");
  await table.getByRole("button", { name: "Show lines for harbor-pine-hp-88241.pdf" }).click();
  await expect(table.getByText("Lines, tax and fees come to $292.99; the invoice says $302.99.")).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Excel" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^dotwell-invoices-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const workbook = await readFile(await download.path());
  expect(workbook.subarray(0, 2).toString("latin1")).toBe("PK");
});

test("another supplier's invoice is partly read", async ({ page }) => {
  await page.goto("/invoices/demo");
  await fileButton(page).setInputFiles(path.join(FIXTURES, "other-labelled.pdf"));
  await expect(page.getByRole("heading", { name: "1 invoice: 1 partly read" })).toBeVisible({ timeout: 30_000 });
  const row = invoicesTable(page).getByRole("row").filter({ hasText: "other-labelled.pdf" });
  await expect(row).toContainText("Partly read");
  await expect(row).toContainText("BPS-1093");
  await expect(row).toContainText("18 Nov 2026");
  await expect(row).toContainText("$1,140.00");
  await row.getByRole("button", { name: "Show notes for other-labelled.pdf" }).click();
  await expect(
    invoicesTable(page).getByText(
      "Read the invoice number, date and total. Reading the lines needs rules for this supplier's layout.",
    ),
  ).toBeVisible();
});

test("files that can't be sent are refused before sending", async ({ page }) => {
  let sent = 0;
  await page.route("**/api/py/invoices/convert", (route) => {
    sent += 1;
    return route.continue();
  });
  await page.goto("/invoices/demo");
  // Within main: Next.js keeps a route announcer with role="alert" outside it.
  const alert = page.getByRole("main").getByRole("alert");

  await fileButton(page).setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(alert).toHaveText("“notes.txt” isn't a PDF. Choose PDF files only.");

  const pdf = await readFile(path.join(SAMPLES, "northbeam-nb-24117.pdf"));
  const eleven = Array.from({ length: 11 }, (_, i) => ({
    name: `invoice-${i + 1}.pdf`,
    mimeType: "application/pdf",
    buffer: pdf,
  }));
  await fileButton(page).setInputFiles(eleven);
  await expect(alert).toHaveText("Choose up to 10 files at a time. You chose 11.");

  const big = { name: "big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(4.5 * 1024 * 1024) };
  await fileButton(page).setInputFiles(big);
  await expect(alert).toHaveText("These files come to 4.5 MB. The limit is 4 MB in total.");
  expect(sent).toBe(0);
});

test("scans and damaged files come back as not read", async ({ page }) => {
  await page.goto("/invoices/demo");
  await fileButton(page).setInputFiles([path.join(FIXTURES, "scan.pdf"), path.join(FIXTURES, "damaged.pdf")]);
  await expect(page.getByRole("heading", { name: "2 invoices: 2 not read" })).toBeVisible({ timeout: 30_000 });
  const table = invoicesTable(page);
  await table.getByRole("button", { name: "Show notes for scan.pdf" }).click();
  await expect(
    table.getByText("This PDF is a scanned image with no text. Reading scans needs OCR, which this demo doesn't do."),
  ).toBeVisible();
  await table.getByRole("button", { name: "Show notes for damaged.pdf" }).click();
  await expect(table.getByText("This PDF is damaged and can't be opened.")).toBeVisible();
});

test("the converter fits a 360px phone", async ({ page }) => {
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/invoices/demo");
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  await useSamples(page);
  const cards = page.getByRole("list", { name: "Invoices" });
  await expect(cards).toBeVisible();
  await expect(invoicesTable(page)).toBeHidden();
  expect(await pageWidth()).toBeLessThanOrEqual(360);

  // A freight invoice's lines are wider than a phone: they scroll inside their box, never the page.
  await cards.getByRole("button", { name: "Show lines for harbor-pine-hp-88207.pdf" }).click();
  const lines = cards.getByRole("region", { name: "Lines of harbor-pine-hp-88207.pdf" });
  await expect(lines).toBeVisible();
  const box = await lines.evaluate((el) => ({ scroll: el.scrollWidth, width: el.clientWidth }));
  expect(box.scroll).toBeGreaterThan(box.width);
  expect(await pageWidth()).toBeLessThanOrEqual(360);
});

test("a failed conversion puts focus back on the control that started it", async ({ page }) => {
  // A 200 that isn't JSON reads as "busy" and, unlike a 4xx or a network failure, logs no console error. The pause
  // keeps the pressed control disabled for a few frames, long enough for the browser to move focus off it.
  let sent = 0;
  await page.route("**/api/py/invoices/convert", async (route) => {
    sent += 1;
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({ status: 200, contentType: "text/plain", body: "not json" });
  });
  await page.goto("/invoices/demo");
  const alert = page.getByRole("main").getByRole("alert");

  const samples = page.getByRole("button", { name: "Use the 6 sample invoices" });
  await samples.focus();
  await page.keyboard.press("Enter");
  await expect(alert).toBeVisible();
  await expect(samples).toBeFocused();

  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Choose PDF files").click();
  await (await chooser).setFiles(path.join(SAMPLES, "northbeam-nb-24117.pdf"));
  await expect.poll(() => sent).toBe(2);
  await expect(alert).toBeVisible();
  await expect(fileButton(page)).toBeFocused();
});

test("the converter works from the keyboard", async ({ page }) => {
  await page.goto("/invoices/demo");
  const samples = page.getByRole("button", { name: "Use the 6 sample invoices" });
  for (let presses = 0; presses < 10; presses += 1) {
    if (await samples.evaluate((button) => button === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(samples).toBeFocused();
  await page.keyboard.press("Enter");

  const summary = page.getByRole("heading", { name: SAMPLES_SUMMARY });
  await expect(summary).toBeFocused({ timeout: 30_000 });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Download Excel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Start over" })).toBeFocused();
  await page.keyboard.press("Tab");
  // The toggle's name follows its words ("Show lines…", then "Hide lines…"), so it is found by the part that stays.
  const toggle = invoicesTable(page).getByRole("button", { name: /lines for northbeam-nb-24117\.pdf$/ });
  await expect(toggle).toHaveAccessibleName("Show lines for northbeam-nb-24117.pdf");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveAccessibleName("Hide lines for northbeam-nb-24117.pdf");
  await expect(invoicesTable(page).getByRole("table", { name: "Lines of northbeam-nb-24117.pdf" })).toBeVisible();
});
