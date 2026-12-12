import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// The form runs in test mode here and on previews: rows go to the server's in-memory stand-in, whose row numbers
// depend on what else that server has been sent, so the tests read them instead of expecting them. A run saves three
// requests on a preview, where they count against the network's five an hour: run it there once an hour at most.
const PAGE = "/forms/demo";
const onPreview = !!process.env.BASE_URL;
const SAVED_HEADING = /^Return (RT-[2-9A-HJ-NP-Z]{6}) is in the test sheet, row (\d+)$/;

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

async function fillIn(page: Page, order = "dw 10482") {
  await page.getByLabel("Order number").fill(order);
  await page.getByLabel("Item").selectOption({ label: "Dot Grid Notebook A5, Black" });
  await page.getByLabel("Quantity").selectOption("2");
  await page.getByLabel("Reason").selectOption({ label: "Arrived damaged" });
  await page.getByRole("radio", { name: "Damaged" }).check();
  await page.getByRole("radio", { name: "A refund" }).check();
}

const send = (page: Page) => page.getByRole("button", { name: "Send return request" }).click();
const savedHeading = (page: Page) => page.getByRole("heading", { name: SAVED_HEADING });

async function expectKept(page: Page, order: string) {
  await expect(page.getByLabel("Order number")).toHaveValue(order);
  await expect(page.getByLabel("Item")).toHaveValue("NBK-DOT-A5-BLACK");
  await expect(page.getByLabel("Quantity")).toHaveValue("2");
  await expect(page.getByLabel("Reason")).toHaveValue("damaged");
  await expect(page.getByRole("radio", { name: "Damaged" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "A refund" })).toBeChecked();
}

test("the form catches mistakes, then adds a row and sends the alert", async ({ page }) => {
  await page.goto(PAGE);
  await expect(page.getByRole("note")).toHaveText(/^Test mode: no real sheet or chat is connected\./);

  // Leaving a field checks it; leaving it right tidies the order number.
  const order = page.getByLabel("Order number");
  await order.fill("dw 1048");
  await order.press("Tab");
  await expect(page.getByText("Order numbers are DW and five digits, like DW-10482.")).toBeVisible();
  await order.fill("");
  await send(page);
  for (const message of [
    "Enter your order number.",
    "Choose the item you're returning.",
    "Choose a reason for the return.",
    "Choose the item's condition.",
    "Choose a refund, an exchange or store credit.",
  ]) {
    await expect(page.getByText(message)).toBeVisible();
  }
  await expect(order).toBeFocused();

  await fillIn(page);
  await order.press("Tab");
  await expect(order).toHaveValue("DW-10482");
  await send(page);
  const heading = savedHeading(page);
  await expect(heading).toBeFocused();
  const [, reference, row] = SAVED_HEADING.exec((await heading.textContent()) ?? "") ?? [];

  const yours = page.getByRole("table", { name: "The sheet's header and your row" }).getByRole("row").last();
  await expect(yours.getByRole("rowheader")).toHaveText(row);
  await expect(yours.getByRole("cell")).toHaveText([
    /^\d{4}-\d\d-\d\d \d\d:\d\d$/,
    reference,
    "DW-10482",
    "Dot Grid Notebook A5, Black",
    "2",
    "Arrived damaged",
    "Damaged",
    "A refund",
  ]);
  await expect(page.getByText(/^Test chat: sent at \d\d:\d\d UTC$/)).toBeVisible();
  await expect(
    page.getByText(
      `Return ${reference} · DW-10482 · 2 × Dot Grid Notebook A5, Black · Arrived damaged · Damaged · wants a refund`,
    ),
  ).toBeVisible();

  await page.getByRole("link", { name: "Send another request" }).click();
  await expect(order).toBeFocused();
  await expect(order).toHaveValue("");
});

test("a refusal keeps every value and says why", async ({ page }) => {
  test.skip(onPreview, "uses up the network's five requests an hour");
  await page.goto(PAGE);
  for (let sent = 1; sent <= 5; sent++) {
    await fillIn(page);
    await send(page);
    await expect(savedHeading(page)).toBeVisible();
    await page.getByRole("link", { name: "Send another request" }).click();
  }
  await fillIn(page, "DW-20517");
  await send(page);
  // Next's own route announcer is an alert too, so the refusal is picked out by its words.
  await expect(page.getByRole("alert").filter({ hasText: "That's a lot of requests" })).toHaveText(
    /^That's a lot of requests from your network\. Try again in \d+ minutes?\.$/,
  );
  await expectKept(page, "DW-20517");
});

test("fits a 360 px screen, with only the sheet scrolling sideways", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(PAGE);
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await pageWidth()).toBeLessThanOrEqual(360);

  await fillIn(page);
  await send(page);
  await expect(savedHeading(page)).toBeVisible();
  expect(await pageWidth()).toBeLessThanOrEqual(360);
  const sheet = page.getByRole("region", { name: "Your row in the sheet" });
  expect(await sheet.evaluate((region) => region.scrollWidth > region.clientWidth)).toBe(true);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the form posts, keeps what was typed when it's refused, then saves", async ({ page }) => {
    await page.goto(PAGE);
    // The browser's own check lets this order number through; the server's doesn't.
    await fillIn(page, "DW-1048");
    await send(page);
    await expect(page.getByText("Order numbers are DW and five digits, like DW-10482.")).toBeVisible();
    await expectKept(page, "DW-1048");

    await page.getByLabel("Order number").fill("DW-10482");
    await send(page);
    await expect(savedHeading(page)).toBeVisible();
    await expect(page.getByText(/^Test chat: sent at \d\d:\d\d UTC$/)).toBeVisible();
    await page.getByRole("link", { name: "Send another request" }).click();
    await expect(page.getByLabel("Order number")).toHaveValue("");
  });
});
