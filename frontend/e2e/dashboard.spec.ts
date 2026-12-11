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

  // Later tasks add their steps here, before the reset.

  const before = await demoCookie(page);
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect.poll(() => demoCookie(page)).not.toBe(before);
  await expect(today(page)).toBeVisible();
});

test("demo pages fit a 360px phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/dashboard/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(today(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  // Later tasks add Orders, an order's page, Inventory, Import and Reports here.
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
