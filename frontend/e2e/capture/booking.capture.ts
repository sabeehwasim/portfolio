import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { drawPointer, press } from "./pointer";

// The overview page's pictures and video, and the home page's third window. `npm run capture:booking`, then
// `npm run make-mp4 -- public/media/booking/demo.webm` for the video's MP4 copy.
const OUT = "public/media/booking";

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

/** Nothing left loading: no placeholders, and the fonts in. */
async function settled(page: Page) {
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

async function capture(page: Page, name: string) {
  await settled(page);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

/** The customer's steps up to the times for a cut and finish with anyone available, on the week's freest day. */
async function toTimes(page: Page) {
  await page.getByRole("link", { name: /^Cut and finish/ }).click();
  await expect(page.getByRole("heading", { name: "Choose a stylist" })).toBeVisible();
  await page.getByRole("link", { name: /^Anyone available/ }).click();
  await expect(page.getByRole("heading", { name: "Choose a time" })).toBeVisible();
  const days = page.getByRole("list", { name: "Days" }).getByRole("link");
  const free = (await days.evaluateAll((links) => links.map((link) => link.getAttribute("aria-label") ?? ""))).map(
    (label) => Number(/(\d+) free time/.exec(label)?.[1] ?? 0),
  );
  await days.nth(free.indexOf(Math.max(...free))).click();
  await expect(page).toHaveURL(/date=/);
}

/** 1280×800 of the page, from `top` down, without scrolling the window. */
async function captureFrom(page: Page, name: string, top: number) {
  await settled(page);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true, clip: { x: 0, y: top, width: 1280, height: 800 } });
}

test("screenshots", async ({ page }) => {
  await page.goto("/booking/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(page.getByRole("heading", { name: "Choose a service" })).toBeVisible();

  await toTimes(page);
  await capture(page, "times");

  await page.getByRole("group").first().getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
  await page.getByRole("textbox", { name: "Name" }).fill("Nora Quinn");
  await page.getByRole("textbox", { name: "Email" }).fill("nora.quinn@example.com");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "You're booked" })).toBeVisible();

  await page.goto("/booking/demo/emails");
  await expect(page.getByRole("heading", { name: "Your Fernlow booking is confirmed", level: 2 })).toBeVisible();
  await capture(page, "email");

  await page.goto("/booking/demo/calendar");
  await expect(page.getByRole("list", { name: "This week" })).toBeVisible();
  await capture(page, "calendar");

  await page.goto("/booking/demo/settings/staff/1");
  await expect(page.getByRole("heading", { name: /^Edit / })).toBeVisible();
  const services = await page.getByText("Services they do").boundingBox();
  if (!services) throw new Error("The stylist form has no services field.");
  await captureFrom(page, "staff-hours", Math.round(services.y) - 24);
});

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
  const views = page.getByRole("navigation", { name: "View as" });
  const started = Date.now();

  await page.goto("/booking/demo");
  await page.mouse.move(640, 600);
  await pause(1200);
  await press(page, page.getByRole("button", { name: "Open the demo" }));
  await expect(page.getByRole("heading", { name: "Choose a service" })).toBeVisible();
  await settled(page);
  await pause(1800);

  // The customer books a cut and finish with whoever is free.
  await press(page, page.getByRole("link", { name: /^Cut and finish/ }));
  await expect(page.getByRole("heading", { name: "Choose a stylist" })).toBeVisible();
  await pause(1200);
  await press(page, page.getByRole("link", { name: /^Anyone available/ }));
  await expect(page.getByRole("heading", { name: "Choose a time" })).toBeVisible();
  await settled(page);
  await pause(1400);
  await press(page, page.getByRole("list", { name: "Days" }).getByRole("link").nth(1));
  await settled(page);
  await pause(1200);
  await press(page, page.getByRole("group").first().getByRole("link").nth(1));
  await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
  await pause(700);
  await press(page, page.getByRole("textbox", { name: "Name" }));
  await page.getByRole("textbox", { name: "Name" }).pressSequentially("Nora Quinn", { delay: 70 });
  await press(page, page.getByRole("textbox", { name: "Email" }));
  await page.getByRole("textbox", { name: "Email" }).pressSequentially("nora.quinn@example.com", { delay: 45 });
  await pause(500);
  await press(page, page.getByRole("button", { name: "Confirm booking" }));
  await expect(page.getByRole("heading", { name: "You're booked" })).toBeVisible();
  await pause(2200);

  // The email it sent.
  await press(page, page.getByRole("link", { name: /^Sent emails/ }));
  await expect(page.getByRole("heading", { name: "Your Fernlow booking is confirmed", level: 2 })).toBeVisible();
  await settled(page);
  await pause(2600);

  // The staff's day, and one appointment.
  await press(page, views.getByRole("link", { name: "Staff" }));
  await expect(page.getByRole("list", { name: "This week" })).toBeVisible();
  await settled(page);
  await pause(2400);
  await press(page, page.getByRole("link", { name: "Next day" }));
  await expect(page).toHaveURL(/date=/);
  await settled(page);
  await pause(1600);
  await press(page, page.locator('a[href^="/booking/demo/calendar/"][aria-label]').first());
  await expect(page.getByRole("heading", { name: "Appointment" })).toBeVisible();
  await settled(page);
  await pause(2200);

  // The owner's settings.
  await press(page, views.getByRole("link", { name: "Admin" }));
  await expect(page.getByRole("heading", { name: "Services", level: 2 })).toBeVisible();
  await settled(page);
  await pause(2200);
  await press(page, page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Opening hours" }));
  await expect(page.getByRole("heading", { name: "Opening hours", level: 2 })).toBeVisible();
  await settled(page);
  await pause(2400);

  const took = Date.now() - started;
  await context.close();
  expect(took, "the video's length in ms").toBeGreaterThanOrEqual(30_000);
  expect(took, "the video's length in ms").toBeLessThanOrEqual(60_000);
  if (!video) throw new Error("The context recorded no video.");
  await video.saveAs(`${OUT}/demo.webm`);
});
