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

test("the first hero window fits at 360px and 1280px", async ({ page }) => {
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const heroWindow = page.getByRole("link", { name: /Screenshot of Orders & inventory dashboard/ });
    await expect(heroWindow).toBeVisible();
    const box = await heroWindow.boundingBox();
    expect(box, `hero window at ${width}px`).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("the home page shows the invoices project", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const problems = page.locator("section", {
    has: page.getByRole("heading", { name: "Everyday problems, working fixes" }),
  });
  await expect(problems.getByRole("link", { name: "Invoices to Excel", exact: true })).toHaveAttribute(
    "href",
    "/invoices",
  );
  await expect(problems.getByRole("link", { name: "Try the converter" })).toHaveAttribute("href", "/invoices/demo");
  // Local and CI builds show hidden projects too (SHOW_HIDDEN_PROJECTS=1), each tagged; a live one has no tag.
  const row = problems.getByRole("listitem").filter({ hasText: "Invoices to Excel" });
  await expect(row.getByText("Not public yet")).toHaveCount(0);

  // The second hero window, beside the dashboard's, on wide screens.
  const second = page.getByRole("link", { name: /Screenshot of Invoices to Excel/ });
  await expect(second).toBeVisible();
  await expect(second).toHaveAttribute("href", "/invoices/demo");
  const box = await second.boundingBox();
  expect(box, "the second hero window").not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
});

test("the home page lists the web scraper, the landing page, the task board, the Chrome extension and the WordPress plugin as live smaller tools", async ({ page }) => {
  await page.goto("/");
  const tools = page.locator("section", { has: page.getByRole("heading", { name: "Smaller tools" }) });
  for (const [title, href, action, actionHref] of [
    ["Web scraper", "/scraper", "Run it", "/scraper/demo"],
    ["Landing page", "/landing", "View the page", "/landing/demo"],
    ["Task board", "/tasks", "Open the board", "/tasks/demo"],
    ["Chrome extension", "/chrome-extension", "Watch the demo", "/chrome-extension#video"],
    ["WordPress plugin", "/wordpress-plugin", "Open in WordPress", "/wordpress-plugin#try"],
  ]) {
    const row = tools.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });
    await expect(row.getByRole("link", { name: title, exact: true })).toHaveAttribute("href", href);
    await expect(row.getByRole("link", { name: action })).toHaveAttribute("href", actionHref);
    await expect(row.getByText("Not public yet")).toHaveCount(0);
  }
});

test("the hero shows three windows on wide screens and only the first on a phone", async ({ page }) => {
  const windows = [
    { name: /Screenshot of Orders & inventory dashboard/, href: "/dashboard/demo" },
    { name: /Screenshot of Invoices to Excel/, href: "/invoices/demo" },
    { name: /Screenshot of Booking system/, href: "/booking/demo" },
  ];
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  for (const { name, href } of windows) {
    const heroWindow = page.getByRole("link", { name });
    await expect(heroWindow).toBeVisible();
    await expect(heroWindow).toHaveAttribute("href", href);
    const box = await heroWindow.boundingBox();
    expect(box, `${href} window at 1280px`).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: windows[0].name })).toBeVisible();
  for (const { name } of windows.slice(1)) await expect(page.getByRole("link", { name })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("pictures load straight from their files on /, /dashboard, /invoices, /booking, /scraper, /landing, /tasks, /chrome-extension and /wordpress-plugin", async ({ page }) => {
  // The site deploys as a Vercel service, which has no image optimiser: a /_next/image
  // address works on a local build but is a 404 once deployed.
  for (const path of ["/", "/dashboard", "/invoices", "/booking", "/scraper", "/landing", "/tasks", "/chrome-extension", "/wordpress-plugin"]) {
    await page.goto(path);
    const pictures = await page.locator("img").all();
    expect(pictures.length, `pictures on ${path}`).toBeGreaterThan(0);
    for (const picture of pictures) {
      await picture.scrollIntoViewIfNeeded();
      await expect.poll(() => picture.evaluate((img) => (img as HTMLImageElement).complete)).toBe(true);
      const { src, width } = await picture.evaluate((img) => {
        const { currentSrc, naturalWidth } = img as HTMLImageElement;
        return { src: currentSrc, width: naturalWidth };
      });
      expect(new URL(src).pathname, `${src} on ${path}`).not.toBe("/_next/image");
      expect(width, `${src} on ${path}`).toBeGreaterThan(0);
    }
  }
});

test("each demo video has an MP4 copy for Safari without WebM", async ({ page, request }) => {
  for (const path of ["/dashboard", "/invoices", "/booking", "/scraper", "/landing", "/tasks", "/chrome-extension", "/wordpress-plugin"]) {
    await page.goto(path);
    const sources = await page
      .locator("video source")
      .evaluateAll((nodes) => nodes.map((node) => ({ src: node.getAttribute("src"), type: node.getAttribute("type") })));
    expect(sources.map((source) => source.type), path).toEqual(["video/webm", "video/mp4"]);
    // Safari asks for video in byte ranges, so ask for the first two bytes rather than the whole file.
    const response = await request.get(sources[1].src!, { headers: { Range: "bytes=0-1" } });
    expect(response.status(), path).toBe(206);
    expect(response.headers()["content-type"], path).toBe("video/mp4");
    expect(response.headers()["content-range"], path).toMatch(/^bytes 0-1\/\d+$/);
  }
});

test("the page opts in to smooth scrolling for anchors only", async ({ page }) => {
  // Next.js turns smooth scrolling off for route changes only when the page says it uses it.
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-scroll-behavior", "smooth");
});

test("the social preview image is served as a PNG", async ({ request }) => {
  const response = await request.get("/opengraph-image");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^image\/png/);
});

for (const slug of ["dashboard", "invoices", "booking", "scraper", "landing", "tasks", "chrome-extension", "wordpress-plugin"]) {
  test(`the /${slug} page has its own share image`, async ({ page, request }) => {
    await page.goto(`/${slug}`);
    // Next.js adds a hash to the image's address, so follow the page's own tag. It names the live site, so ask
    // this server for the same path.
    const content = await page.locator('meta[property="og:image"]').getAttribute("content");
    const image = new URL(content ?? "", page.url());
    expect(image.pathname.startsWith(`/${slug}/opengraph-image`), image.pathname).toBe(true);
    const response = await request.get(image.pathname + image.search);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^image\/png/);
  });
}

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
