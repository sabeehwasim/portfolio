import { createHmac, randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { EXPIRED_TITLE } from "../features/dashboard/copy";
import { SITE } from "../lib/site";
import { expect, test } from "./fixtures";

const today = (page: Page) => page.getByRole("heading", { level: 1, name: "Today" });

async function demoCookie(page: Page): Promise<string | undefined> {
  return (await page.context().cookies()).find((cookie) => cookie.name === "dotwell_demo")?.value;
}

test("main flow", async ({ page }) => {
  // Nothing from the start to the reset may log an error in the browser.
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/dashboard/demo");
  await expect(page.getByText(SITE.demoNote)).toBeVisible();
  await expect(page.getByRole("link", { name: "Hire me on Upwork" })).toHaveCount(0);

  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(today(page)).toBeVisible();
  await expect(page.getByText("Your demo copy, resets after 24 hours")).toBeVisible();

  // Today: pack the oldest order, then restock the product closest to selling out.
  const toPack = Number(await page.getByTestId("to-pack-count").textContent());
  await page.getByRole("button", { name: "Mark packed" }).first().click();
  await expect(page.getByRole("status")).toContainText("marked packed");
  await expect(page.getByTestId("to-pack-count")).toHaveText(String(toPack - 1));
  await page.getByRole("button", { name: /^Restock / }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Restock", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("restocked to");

  // Orders: filter, search from the top bar (which keeps the filter), clear, change a page at once, export.
  const tabs = page.getByRole("navigation", { name: "Dashboard" });
  await tabs.getByRole("link", { name: /^Orders/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  await expect(page).toHaveTitle("Orders | Dashboard demo | Sabeeh Wasim");
  // The focus outline shows without reshaping the control: a round status button stays round.
  const firstStatus = page.getByRole("button", { name: /status of order/ }).first();
  const radius = await firstStatus.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
  await page.locator("tbody tr").first().getByRole("link").focus();
  await page.keyboard.press("Tab");
  await expect(firstStatus).toBeFocused();
  expect(await firstStatus.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
  expect(await firstStatus.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe(radius);
  await page.getByRole("checkbox", { name: "To pack" }).check();
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/status=to_pack/);
  const customers = page.getByTestId("order-customer");
  const customer = (await customers.first().textContent()) ?? "";
  const search = page.getByRole("searchbox", { name: "Search orders" });
  await search.fill(customer);
  await search.press("Enter");
  await expect(page).toHaveURL(/[?&]q=.*status=to_pack/);
  await expect(customers.first()).toHaveText(customer);
  await expect(customers.filter({ hasNotText: customer })).toHaveCount(0);
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/dashboard\/demo\/orders$/);
  await page.getByRole("checkbox", { name: "Select all orders on this page" }).check();
  await page.getByRole("button", { name: "Mark shipped" }).click();
  await expect(page.getByRole("status")).toContainText("orders marked shipped");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^dotwell-orders-\d{4}-\d{2}-\d{2}\.csv$/);

  // Order detail: open the first order and change its status from the same menu.
  await page.locator("tbody tr").first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: /^Order #\d+$/ })).toBeVisible();
  const detailStatus = page.getByRole("button", { name: /status of order/ });
  await detailStatus.click();
  await page.getByRole("menuitemradio", { name: "Delivered" }).click();
  await expect(page.getByRole("status")).toContainText("marked delivered");
  await expect(detailStatus).toHaveText("Delivered");

  // Inventory: show only what is running low, change a stock level in place, export.
  await tabs.getByRole("link", { name: "Inventory" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Inventory" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Running low only" }).check();
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/low=1/);
  const states = page.getByTestId("stock-state");
  await expect(states.first()).toBeVisible();
  for (const state of await states.allTextContents()) expect(["Low", "Out of stock"]).toContain(state);
  await page.getByRole("button", { name: /^Edit stock for / }).first().click();
  const stockField = page.getByRole("spinbutton", { name: /^Stock for / });
  await stockField.fill("40");
  await stockField.press("Enter");
  await expect(page.getByRole("status")).toContainText("set to 40");
  const inventoryDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await inventoryDownload).suggestedFilename()).toMatch(/^dotwell-inventory-\d{4}-\d{2}-\d{2}\.csv$/);

  // Import: preview the sample file, apply it, and find a product it added.
  await page.getByRole("link", { name: "Import CSV" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Import CSV" })).toBeVisible();
  await page.getByRole("button", { name: "Try a sample file" }).click();
  await expect(page.getByRole("table", { name: "New products" }).getByRole("row")).toHaveCount(3);
  await expect(page.getByRole("table", { name: "Errors" }).getByRole("row")).toHaveCount(2);
  await page.getByRole("button", { name: /^Apply \d+ changes$/ }).click();
  await expect(page.getByRole("status")).toContainText("Applied");
  await tabs.getByRole("link", { name: "Inventory" }).click();
  await page.getByRole("searchbox", { name: "Search products" }).fill("STK-ROUND-SAGE");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByRole("cell", { name: "STK-ROUND-SAGE" })).toBeVisible();

  // Reports: the last 7 days, then 30.
  await tabs.getByRole("link", { name: "Reports" }).click();
  await expect(page.getByRole("img", { name: "Revenue per day, last 7 days" })).toBeVisible();
  await page.getByRole("link", { name: "30 days" }).click();
  await expect(page).toHaveURL(/period=30/);
  await expect(page.getByRole("img", { name: "Revenue per day, last 30 days" })).toBeVisible();
  // The chart's table of values is for screen readers: it must not stretch the page below its content.
  const tableHeight = await page.evaluate(() => {
    const table = document.querySelector("table");
    const withTable = document.documentElement.scrollHeight;
    table?.style.setProperty("display", "none");
    const withoutTable = document.documentElement.scrollHeight;
    table?.style.removeProperty("display");
    return withTable - withoutTable;
  });
  expect(tableHeight).toBe(0);

  // Reset: a fresh copy, with the sample data as it was at the start.
  await tabs.getByRole("link", { name: "Today" }).click();
  await expect(today(page)).toBeVisible();
  const before = await demoCookie(page);
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect.poll(() => demoCookie(page)).not.toBe(before);
  await expect(today(page)).toBeVisible();
  await expect(page.getByTestId("to-pack-count")).toHaveText(String(toPack));
  expect(errors).toEqual([]);
});

test("two visitors don't see each other's changes", async ({ page, newVisitor }) => {
  await page.goto("/dashboard/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(today(page)).toBeVisible();
  const toPack = Number(await page.getByTestId("to-pack-count").textContent());
  await page.getByRole("button", { name: "Mark packed" }).first().click();
  await expect(page.getByTestId("to-pack-count")).toHaveText(String(toPack - 1));

  // A second visitor gets a copy of their own, as it was before the first one's change.
  const other = await (await newVisitor()).newPage();
  await other.goto("/dashboard/demo");
  await other.getByRole("button", { name: "Open the demo" }).click();
  await expect(today(other)).toBeVisible();
  await expect(other.getByTestId("to-pack-count")).toHaveText(String(toPack));

  // Starting it changed nothing for the first visitor.
  await page.reload();
  await expect(today(page)).toBeVisible();
  await expect(page.getByTestId("to-pack-count")).toHaveText(String(toPack - 1));
});

test("demo pages fit a 360px phone", async ({ page }) => {
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  await page.setViewportSize({ width: 360, height: 800 });
  // The overview page fits too, and its button makes the copy and lands on Today.
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1, name: "Orders & inventory dashboard" })).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: "Try it live" }).click();
  await expect(page).toHaveURL(/\/dashboard\/demo$/);
  await expect(today(page)).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  // Orders' table is wider than a phone: it scrolls inside its panel, never the page.
  await page.goto("/dashboard/demo/orders");
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  // An order's page stacks to fit.
  await page.locator("tbody tr").first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: /^Order #\d+$/ })).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  // Inventory's table scrolls inside its panel too.
  await page.goto("/dashboard/demo/inventory");
  await expect(page.getByRole("heading", { level: 1, name: "Inventory" })).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  // So do the import preview's tables.
  await page.goto("/dashboard/demo/inventory/import");
  await page.getByRole("button", { name: "Try a sample file" }).click();
  await expect(page.getByRole("table", { name: "New products" })).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  // Reports' 30 bars shrink to fit.
  await page.goto("/dashboard/demo/reports?period=30");
  await expect(page.getByRole("img", { name: "Revenue per day, last 30 days" })).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(360);
});

test("demo pages fit a tablet either way up", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/dashboard/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(today(page)).toBeVisible();
  const tabs = [
    ["/dashboard/demo", "Today"],
    ["/dashboard/demo/orders", "Orders"],
    ["/dashboard/demo/inventory", "Inventory"],
    ["/dashboard/demo/reports?period=30", "Reports"],
  ] as const;
  // The top bar needs about 910px on one row, so narrower screens give the tabs a row of their own.
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 1024 });
    for (const [path, heading] of tabs) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${width}px`).toBe(0);
    }
  }
});

test("a sub-page without a copy goes to the start card", async ({ page }) => {
  await page.goto("/dashboard/demo/orders");
  await expect(page).toHaveURL(/\/dashboard\/demo$/);
  await expect(page.getByRole("button", { name: "Open the demo" })).toBeVisible();
});

test("export without a copy goes to the start card", async ({ page }) => {
  const response = await page.request.get("/dashboard/demo/orders/export.csv", { maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toMatch(/\/dashboard\/demo$/);
});

test("an export after the copy has gone shows the expired notice on the page", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "uses one of the ten starts an hour, and works the same on any server");
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  let downloads = 0;
  page.on("download", () => (downloads += 1));
  await page.goto("/dashboard/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(today(page)).toBeVisible();
  await page.getByRole("link", { name: "All orders" }).click();
  const heading = page.getByRole("heading", { level: 1, name: "Orders" });
  await expect(heading).toBeVisible();

  // The copy's cookie goes mid-visit; the export finds no copy, and the page says so where it is.
  await page.context().clearCookies();
  await page.getByRole("link", { name: "Export CSV" }).click();
  await expect(page.getByRole("alert").filter({ hasText: EXPIRED_TITLE })).toBeVisible();
  await expect(heading).toBeVisible();
  expect(downloads).toBe(0);
  expect(errors).toEqual([]);
});

test("returning to the import page starts fresh", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "uses one of the ten starts an hour, and works the same on any server");
  const tab = (name: string) => page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name });
  const importHeading = page.getByRole("heading", { level: 1, name: "Import CSV" });
  const preview = page.getByRole("heading", { name: /^Preview of / });
  const applied = page.getByText(/^Applied \d+ changes?\. Open inventory$/);
  await page.goto("/dashboard/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(today(page)).toBeVisible();

  // A preview left open: back by the Import CSV link, then by the back button.
  await page.getByRole("link", { name: "Import CSV" }).click();
  await page.getByRole("button", { name: "Try a sample file" }).click();
  await expect(preview).toBeVisible();
  await tab("Orders").click();
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  await page.getByRole("link", { name: "Import CSV" }).click();
  await expect(importHeading).toBeVisible();
  await expect(page.getByRole("button", { name: "Try a sample file" })).toBeVisible();
  await expect(preview).toHaveCount(0);

  await page.getByRole("button", { name: "Try a sample file" }).click();
  await expect(preview).toBeVisible();
  await tab("Orders").click();
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  await page.goBack();
  await expect(importHeading).toBeVisible();
  await expect(page.getByRole("button", { name: "Try a sample file" })).toBeVisible();
  await expect(preview).toHaveCount(0);

  // The line that confirms an applied file belongs to that visit only.
  await page.getByRole("button", { name: "Try a sample file" }).click();
  await page.getByRole("button", { name: /^Apply \d+ changes?$/ }).click();
  await expect(applied).toBeVisible();
  await tab("Orders").click();
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  await page.goBack();
  await expect(importHeading).toBeVisible();
  await expect(applied).toHaveCount(0);
});

test("the demo bar's links show a focus outline that stands out on the dark bar", async ({ page }) => {
  await page.goto("/dashboard/demo");
  for (const name of ["Back to portfolio", "View code"]) {
    await page.keyboard.press("Tab");
    const link = page.getByRole("link", { name });
    await expect(link).toBeFocused();
    // WCAG's 3:1 for a focus indicator, measured against the bar the outline is drawn on.
    const { style, contrast } = await link.evaluate((el) => {
      const channels = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const luminance = (color: string) => {
        const [r, g, b] = channels(color).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      let bar = el.parentElement;
      while (bar && getComputedStyle(bar).backgroundColor === "rgba(0, 0, 0, 0)") bar = bar.parentElement;
      const outline = getComputedStyle(el);
      const [light, dark] = [luminance(outline.outlineColor), luminance(getComputedStyle(bar!).backgroundColor)].sort((a, b) => b - a);
      return { style: outline.outlineStyle, contrast: (light + 0.05) / (dark + 0.05) };
    });
    expect(style, name).toBe("solid");
    expect(contrast, name).toBeGreaterThanOrEqual(3);
  }
});

test("starting a new copy from the expired notice clears the notice", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "uses two of the ten starts an hour, and works the same on any server");
  await page.goto("/dashboard/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(today(page)).toBeVisible();

  // The copy's cookie goes mid-visit, so the next change finds no copy.
  await page.context().clearCookies();
  await page.getByRole("button", { name: "Mark packed" }).first().click();
  const notice = page.getByRole("alert").filter({ hasText: EXPIRED_TITLE });
  await expect(notice).toBeVisible();

  await notice.getByRole("button", { name: "Start a new copy" }).click();
  await expect.poll(() => demoCookie(page)).not.toBeUndefined();
  await expect(today(page)).toBeVisible();
  await expect(notice).toBeHidden();
});

test("an expired copy offers a new one", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local test secret");
  const id = randomUUID();
  const signature = createHmac("sha256", "e2e-only-secret").update(id).digest("base64url");
  await page
    .context()
    .addCookies([{ name: "dotwell_demo", value: `${id}.${signature}`, domain: "localhost", path: "/dashboard" }]);

  await page.goto("/dashboard/demo");
  await expect(page.getByRole("heading", { name: EXPIRED_TITLE })).toBeVisible();
  await page.getByRole("button", { name: "Start a new copy" }).click();
  await expect(today(page)).toBeVisible();
});
