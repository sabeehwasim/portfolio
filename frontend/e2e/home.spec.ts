import type { ConsoleMessage } from "@playwright/test";
import { expect, test } from "./fixtures";

const UPWORK = "https://www.upwork.com/freelancers/~0165cc775e118565a3";

/**
 * Next.js prefetches linked pages. Projects that aren't built yet have no page, so on
 * previews and local builds those prefetches 404. Only that case is ignored.
 */
function isPrefetchOfUnbuiltPage(msg: ConsoleMessage): boolean {
  if (!msg.text().startsWith("Failed to load resource")) return false;
  const url = msg.location().url;
  return url !== "" && new URL(url).searchParams.has("_rsc");
}

test("the home page leads with the headline and the Upwork link", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "I build web apps, dashboards and automation tools for small businesses.",
  );
  const upwork = page.getByRole("link", { name: "Hire me on Upwork" }).first();
  await expect(upwork).toHaveAttribute("href", UPWORK);
});

test("the home page logs no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && !isPrefetchOfUnbuiltPage(msg)) errors.push(msg.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("the home page fits a 360px phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(360);
});

test("the social preview image is served as a PNG", async ({ request }) => {
  const response = await request.get("/opengraph-image");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^image\/png/);
});

test("an unknown address shows the not-found page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
});

test("keyboard users start at the name link, with a visible focus outline", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const focused = page.locator(":focus");
  await expect(focused).toHaveText("Sabeeh Wasim");
  const outline = await focused.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
});
