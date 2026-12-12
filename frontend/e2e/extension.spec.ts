import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { readZip } from "../tests/unit/extension/zip-reader";
import { expect, test } from "./extension";
import { LOCAL_URL } from "../playwright.config";

// The extension loads into a Chromium these tests start, so they run against the local site only.
test.skip(!!process.env.BASE_URL, "a preview run can't load the extension into its browser");

const SAMPLE = "/chrome-extension/sample";
const PRICES_HEADER = "Code\tProduct\tPack\tUnit price\tTrade price\tMargin\tPrice change";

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

const panel = (page: Page) => page.getByRole("dialog", { name: "Table Export" });
const entry = (page: Page, name: string) => panel(page).getByRole("button", { name: new RegExp(`^${name}`) });

async function openSample(page: Page, openPanel: (page: Page) => Promise<void>) {
  await page.goto(SAMPLE);
  await openPanel(page);
  await expect(panel(page)).toBeVisible();
}

test("lists the sample page's three tables with their names and sizes", async ({ page, openPanel }) => {
  await openSample(page, openPanel);
  await expect(panel(page).getByText("3 tables on this page")).toBeVisible();
  await expect(panel(page).getByRole("listitem")).toHaveText([
    /Wholesale prices, spring 2027\s*11 rows × 7 columns/,
    /Delivery charges\s*6 rows × 6 columns/,
    /Minimum order\s*4 rows × 2 columns/,
  ]);
});

test("hovering an entry outlines its table; picking on the page chooses one", async ({ page, openPanel }) => {
  await openSample(page, openPanel);
  await entry(page, "Delivery charges").hover();
  const outline = page.locator("[data-table-export] .outline");
  await expect(outline).toBeVisible();
  const delivery = page.getByRole("table", { name: "Delivery charges" });
  // The page scrolls smoothly to the table; the box follows it there.
  await expect.poll(async () => {
    const [box, table] = [await outline.boundingBox(), await delivery.boundingBox()];
    return box && table ? Math.max(Math.abs(box.x + 4 - table.x), Math.abs(box.y + 4 - table.y),
      Math.abs(box.width - 8 - table.width), Math.abs(box.height - 8 - table.height)) : Infinity;
  }).toBeLessThan(2);

  await panel(page).getByRole("button", { name: "Pick on the page" }).click();
  await expect(panel(page).getByRole("status")).toHaveText("Click a table on the page. Esc cancels.");
  await delivery.getByRole("cell", { name: "Scotland" }).click();
  await expect(panel(page).getByRole("heading", { name: "Delivery charges" })).toBeVisible();
  const preview = panel(page).getByRole("table", { name: "First rows of Delivery charges" });
  await expect(preview.getByText("UK mainland")).toHaveCount(2);
  await expect(preview.getByText("Not available")).toHaveCount(4);
});

test("Copy puts the table on the clipboard as tab-separated rows", async ({ page, context, openPanel }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: LOCAL_URL });
  await openSample(page, openPanel);
  await entry(page, "Wholesale prices, spring 2027").click();
  await panel(page).getByRole("button", { name: "Copy for Excel or Sheets" }).click();
  await expect(panel(page).getByRole("status")).toHaveText("Copied 11 rows");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text.split("\r\n").slice(0, 2)).toEqual([
    PRICES_HEADER,
    "007\tFountain pen, teal\tBox of 10\t£12.00\t£7.80\t35%\t−£0.20",
  ]);
  expect(text.split("\r\n")).toHaveLength(11);
});

test("Download Excel and Download CSV save the chosen table", async ({ page, openPanel }) => {
  await openSample(page, openPanel);
  await entry(page, "Wholesale prices, spring 2027").click();

  const [excel] = await Promise.all([
    page.waitForEvent("download"),
    panel(page).getByRole("button", { name: "Download Excel" }).click(),
  ]);
  expect(excel.suggestedFilename()).toBe("wholesale-prices-spring-2027.xlsx");
  await expect(panel(page).getByRole("status")).toHaveText("Saved wholesale-prices-spring-2027.xlsx");
  const files = readZip(new Uint8Array(await readFile(await excel.path())));
  const decode = (name: string) => new TextDecoder().decode(files.get(name));
  expect(decode("xl/workbook.xml")).toContain('<sheet name="Wholesale prices, spring 2027"');
  // The pencils' unit price, £1.20, as a number.
  expect(decode("xl/worksheets/sheet1.xml")).toMatch(/<c r="D3" s="\d+"><v>1\.2<\/v><\/c>/);

  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    panel(page).getByRole("button", { name: "Download CSV" }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe("wholesale-prices-spring-2027.csv");
  const text = await readFile(await csv.path(), "utf8");
  expect(text.startsWith(`\uFEFF${PRICES_HEADER.replaceAll("\t", ",")}\r\n`)).toBe(true);
  expect(text).toContain('007,"Fountain pen, teal",Box of 10,£12.00,£7.80,35%,−£0.20\r\n');
});

test("Esc closes the panel and gives focus back; the toolbar button again closes it", async ({ page, openPanel }) => {
  await page.goto(SAMPLE);
  const back = page.getByRole("link", { name: "Back to portfolio" });
  await back.focus();
  await openPanel(page);
  await expect(panel(page).getByRole("button", { name: "Pick on the page" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(back).toBeFocused();

  await openPanel(page);
  await expect(panel(page)).toBeVisible();
  await openPanel(page);
  await expect(panel(page)).toHaveCount(0);
});

test("a right-to-left page doesn't mirror the panel", async ({ page, openPanel }) => {
  await page.goto(SAMPLE);
  await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
  await openPanel(page);
  const heading = panel(page).getByRole("heading", { name: "Table Export" });
  await expect(heading).toBeVisible();
  expect(await heading.evaluate((el) => getComputedStyle(el).direction)).toBe("ltr");
  const title = await heading.boundingBox();
  const close = await panel(page).getByRole("button", { name: "Close Table Export" }).boundingBox();
  expect(close!.x).toBeGreaterThan(title!.x);
});

test("a page's own styles don't reach the panel", async ({ page, openPanel }) => {
  await openSample(page, openPanel);
  const heading = panel(page).getByRole("heading", { name: "Table Export" });
  const look = () => heading.evaluate((el) => {
    const style = getComputedStyle(el);
    return { fontSize: style.fontSize, color: style.color, fontFamily: style.fontFamily };
  });
  const before = await look();
  await openPanel(page);
  await expect(panel(page)).toHaveCount(0);

  // The panel's host is the one div directly inside html.
  await page.addStyleTag({
    content: `* { font-size: 40px !important; color: red !important; font-family: serif !important; }
      html > div { display: none !important; } [data-table-export] table, .preview table { display: none !important; }`,
  });
  await openPanel(page);
  await expect(panel(page)).toBeVisible();
  expect(await look()).toEqual(before);
  await entry(page, "Minimum order").click();
  await expect(panel(page).getByRole("table", { name: "First rows of Minimum order" })).toBeVisible();
});
