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

  // Later tasks add their steps here, before the reset.

  const before = await demoCookie(page);
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect.poll(() => demoCookie(page)).not.toBe(before);
  await expect(today(page)).toBeVisible();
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
