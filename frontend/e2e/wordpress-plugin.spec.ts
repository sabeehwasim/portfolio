import { expect, test } from "./fixtures";

const PAGE = "/wordpress-plugin";
const ZIP = "/downloads/sw-opening-hours.zip";
// Vercel adds its toolbar to preview deployments, never to the live site: it's the host's request, not the page's.
const VERCEL_TOOLBAR = "https://vercel.live/";

test("the plugin page makes no third-party request before Start the demo site", async ({ page, baseURL }) => {
  const site = new URL(baseURL!).origin;
  const elsewhere: string[] = [];
  // Every request that would leave the site is stopped and noted. Stopping them also keeps this test from
  // downloading the demo site, and keeps the preview's bypass header, which goes with every request, on the site.
  await page.route(
    (url) => url.origin !== site,
    (route) => {
      const url = route.request().url();
      if (!url.startsWith(VERCEL_TOOLBAR)) elsewhere.push(url);
      return route.abort();
    },
  );

  await page.goto(PAGE);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.waitForLoadState("networkidle");
  expect(elsewhere).toEqual([]);

  await page.getByRole("button", { name: "Start the demo site" }).click();
  await expect(page.getByTitle("Opening Hours demo site in WordPress Playground")).toBeVisible();
  await expect.poll(() => elsewhere.some((url) => url.startsWith("https://playground.wordpress.net/"))).toBe(true);
  expect(elsewhere.every((url) => url.startsWith("https://playground.wordpress.net/"))).toBe(true);
});

test("the plugin page has the download with its size", async ({ page, request }) => {
  await page.goto(PAGE);
  const link = page.getByRole("link", { name: /^Download the plugin \(\d+ KB\)$/ });
  await expect(link).toHaveAttribute("href", ZIP);
  const shown = Number(/\((\d+) KB\)/.exec(await link.innerText())?.[1]);

  const response = await request.get(ZIP);
  expect(response.status()).toBe(200);
  const zip = await response.body();
  expect(Math.ceil(zip.length / 1024)).toBe(shown);
  // A zip starts with its first local file header.
  expect([...zip.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
});
