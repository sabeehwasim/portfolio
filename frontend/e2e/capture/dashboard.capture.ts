import { mkdirSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";

// The overview page's pictures and video, and the home page's project card. `npm run capture:dashboard`, then
// `npm run make-mp4 -- public/media/dashboard/demo.webm` for the video's MP4 copy.
const OUT = "public/media/dashboard";

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

/** Nothing left loading: no busy regions and no page skeletons, each of which says "Loading…" to screen readers. */
async function settled(page: Page) {
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
  await expect(page.getByText("Loading…", { exact: true })).toHaveCount(0);
}

/** The viewport once everything is in, the Orders tab's badge (which loads on its own) and the fonts included. */
async function capture(page: Page, name: string) {
  await settled(page);
  await expect(page.getByRole("link", { name: /orders to pack/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

test("screenshots", async ({ page }) => {
  await page.goto("/dashboard/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  // The pointer waits in the corner, so no hover state shows.
  await page.mouse.move(0, 0);
  await capture(page, "today");

  await page.goto("/dashboard/demo/orders");
  await settled(page);
  await page.getByRole("button", { name: /status of order/ }).first().click();
  await expect(page.getByRole("menu")).toBeVisible();
  await capture(page, "orders-status-menu");

  await page.goto("/dashboard/demo/inventory/import");
  await settled(page);
  await page.getByRole("button", { name: "Try a sample file" }).click();
  await expect(page.getByRole("table", { name: "New products" })).toBeVisible();
  await page.mouse.move(0, 0);
  await capture(page, "import-preview");

  await page.goto("/dashboard/demo/reports?period=30");
  await expect(page.getByRole("img", { name: "Revenue per day, last 30 days" })).toBeVisible();
  await capture(page, "reports");
});

/**
 * Playwright's recordings have no pointer, so the video draws one: an arrow that follows the mouse, and a ring
 * that spreads from each click. It runs in the page, so it can't use anything from this file.
 */
function drawPointer() {
  let x = -40;
  let y = -40;
  addEventListener(
    "mousemove",
    (event) => {
      x = event.clientX;
      y = event.clientY;
      let arrow = document.getElementById("capture-pointer");
      if (!arrow) {
        const svgNs = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNs, "svg");
        const path = document.createElementNS(svgNs, "path");
        const attributes = {
          d: "M2 2v17l4.6-4.3 3 6.8 3-1.3-3-6.7H16z",
          fill: "#111418",
          stroke: "#fff",
          "stroke-width": "1.6",
          "stroke-linejoin": "round",
        };
        for (const [name, value] of Object.entries(attributes)) path.setAttribute(name, value);
        for (const [name, value] of Object.entries({ width: "22", height: "24", viewBox: "0 0 22 24" })) {
          svg.setAttribute(name, value);
        }
        svg.append(path);
        arrow = document.createElement("div");
        arrow.id = "capture-pointer";
        arrow.append(svg);
        Object.assign(arrow.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none" });
        document.body.append(arrow);
      }
      arrow.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
    },
    true,
  );
  addEventListener(
    "mousedown",
    () => {
      const ring = document.createElement("div");
      Object.assign(ring.style, {
        position: "fixed",
        left: `${x - 18}px`,
        top: `${y - 18}px`,
        width: "36px",
        height: "36px",
        borderRadius: "50%",
        border: "3px solid rgb(17 20 24 / 0.55)",
        boxShadow: "0 0 0 2px rgb(255 255 255 / 0.7)",
        zIndex: "2147483646",
        pointerEvents: "none",
      });
      document.body.append(ring);
      const spread = ring.animate(
        [
          { transform: "scale(0.3)", opacity: 0.8 },
          { transform: "scale(1.3)", opacity: 0 },
        ],
        { duration: 550, easing: "ease-out" },
      );
      spread.onfinish = () => ring.remove();
    },
    true,
  );
}

/** Glides the pointer to the middle of `target` and rests there a moment before clicking, as a person would. */
async function press(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("The control to press has no box on the page.");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 20 });
  await page.waitForTimeout(220);
  await target.click();
}

test("video", async ({ browser, baseURL }, testInfo) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    recordVideo: { dir: testInfo.outputPath("video"), size: { width: 1280, height: 800 } },
  });
  await context.addInitScript(drawPointer);
  const page = await context.newPage();
  const video = page.video();
  const pause = (ms: number) => page.waitForTimeout(ms);
  const tabs = page.getByRole("navigation", { name: "Dashboard" });
  const started = Date.now();

  await page.goto("/dashboard/demo");
  await page.mouse.move(640, 640);
  await pause(1200);
  await press(page, page.getByRole("button", { name: "Open the demo" }));
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await settled(page);
  await pause(2000);

  // Today: pack the oldest order, then restock the product closest to selling out.
  await press(page, page.getByRole("button", { name: "Mark packed" }).first());
  await expect(page.getByRole("status")).toContainText("marked packed");
  await pause(1600);
  await press(page, page.getByRole("button", { name: /^Restock / }).first());
  await pause(900);
  await press(page, page.getByRole("dialog").getByRole("button", { name: "Restock", exact: true }));
  await expect(page.getByRole("status")).toContainText("restocked to");
  await pause(1600);

  // Orders: show the ones to pack, and move one along from its status menu.
  await press(page, tabs.getByRole("link", { name: /^Orders/ }));
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  await settled(page);
  await pause(1200);
  await press(page, page.getByRole("checkbox", { name: "To pack" }));
  await press(page, page.getByRole("button", { name: "Apply", exact: true }));
  await expect(page).toHaveURL(/status=to_pack/);
  await settled(page);
  await pause(1200);
  await press(page, page.getByRole("button", { name: /status of order/ }).first());
  await pause(800);
  await press(page, page.getByRole("menuitemradio", { name: "Packed" }));
  await expect(page.getByRole("status")).toContainText("marked packed");
  await pause(1600);

  // One order's page.
  await press(page, page.locator("tbody tr").first().getByRole("link"));
  await expect(page.getByRole("heading", { level: 1, name: /^Order #\d+$/ })).toBeVisible();
  await settled(page);
  await pause(2200);

  // Inventory: what is running low, and a stock level changed in place.
  await press(page, tabs.getByRole("link", { name: "Inventory" }));
  await expect(page.getByRole("heading", { level: 1, name: "Inventory" })).toBeVisible();
  await settled(page);
  await pause(1000);
  await press(page, page.getByRole("checkbox", { name: "Running low only" }));
  await press(page, page.getByRole("button", { name: "Apply", exact: true }));
  await expect(page).toHaveURL(/low=1/);
  await settled(page);
  await pause(1000);
  await press(page, page.getByRole("button", { name: /^Edit stock for / }).first());
  const stock = page.getByRole("spinbutton", { name: /^Stock for / });
  await stock.fill("");
  await stock.pressSequentially("40", { delay: 160 });
  await pause(300);
  await stock.press("Enter");
  await expect(page.getByRole("status")).toContainText("set to 40");
  await pause(1600);

  // Import: preview the sample file, then apply it.
  await press(page, page.getByRole("link", { name: "Import CSV" }));
  await expect(page.getByRole("heading", { level: 1, name: "Import CSV" })).toBeVisible();
  await settled(page);
  await pause(900);
  await press(page, page.getByRole("button", { name: "Try a sample file" }));
  await expect(page.getByRole("table", { name: "New products" })).toBeVisible();
  await pause(1500);
  await page.mouse.wheel(0, 420);
  await pause(1800);
  await press(page, page.getByRole("button", { name: /^Apply \d+ changes$/ }));
  await expect(page.getByRole("status")).toContainText("Applied");
  await pause(1600);

  // Reports: the last 7 days, then 30.
  await press(page, tabs.getByRole("link", { name: "Reports" }));
  await expect(page.getByRole("img", { name: "Revenue per day, last 7 days" })).toBeVisible();
  await settled(page);
  await pause(2200);
  await press(page, page.getByRole("link", { name: "30 days" }));
  await expect(page.getByRole("img", { name: "Revenue per day, last 30 days" })).toBeVisible();
  await settled(page);
  await pause(2600);

  const took = Date.now() - started;
  await context.close();
  expect(took, "the video's length in ms").toBeGreaterThanOrEqual(30_000);
  expect(took, "the video's length in ms").toBeLessThanOrEqual(60_000);
  if (!video) throw new Error("The context recorded no video.");
  await video.saveAs(`${OUT}/demo.webm`);
});
