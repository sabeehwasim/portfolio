import { mkdirSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { drawPointer, hover, press } from "./pointer";

// The launch page's overview pictures and video, and its card on the home page. `npm run capture:landing`, then
// `npm run make-mp4 -- public/media/landing/demo.webm` for the video's MP4 copy. Captures run against the local
// build's in-memory database, so the sign-ups they send are thrown away with the server.
const OUT = "public/media/landing";
const PAGE = "/landing/demo";

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

/** The first rise has played out, the peak notice has landed, and the fonts are in. */
async function risen(page: Page) {
  await expect(page.getByText("Time to bake.", { exact: false })).toBeVisible({ timeout: 10_000 });
  await settled(page);
}

/** Every animation that ends has ended (the peak notice takes 420 ms to slide in), and the fonts are in. */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ).then(() => document.fonts.ready.then(() => undefined)),
  );
}

/** No hover and no focus ring: the pointer waits in the corner, and nothing keeps focus. */
async function capture(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await settled(page);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

/** Scrolls so `target` sits near the top of the window. */
async function toTop(page: Page, target: Locator, gap = 24) {
  await target.evaluate((el, space) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - space), gap);
}

const waitlist = (page: Page) => page.getByRole("region", { name: "Join the waitlist" });
const join = (page: Page) => page.getByRole("button", { name: "Join the waitlist" });

async function fillIn(page: Page) {
  await page.getByLabel("First name").fill("Maya");
  await page.getByLabel("Email").fill("maya@example.com");
  await page.getByLabel("Your jar").selectOption({ label: "Wide mouth (86 mm)" });
  await page.getByRole("radio", { name: "Every week" }).check();
}

test("screenshots", async ({ page }) => {
  await page.goto(PAGE);
  await risen(page);
  await capture(page, "hero");

  // Sent empty: the button is at the form's foot, so the page is framed on the form once the errors are up.
  await join(page).click();
  await expect(page.getByText("Choose how often you bake.")).toBeVisible();
  await toTop(page, waitlist(page));
  await capture(page, "form-errors");

  await fillIn(page);
  await join(page).click();
  await expect(page.getByRole("heading", { name: "You're on the list, Maya." })).toBeVisible();
  await toTop(page, waitlist(page));
  await capture(page, "signed-up");
});

test("phone", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(PAGE);
  await risen(page);
  await capture(page, "phone");
  await context.close();
});

/** Drags the slider's thumb to `value`, then nudges it with the arrow keys if the drag landed a degree out. */
async function slide(page: Page, slider: Locator, value: number) {
  const box = await slider.boundingBox();
  if (!box) throw new Error("No slider on the page.");
  const [min, max] = [Number(await slider.getAttribute("min")), Number(await slider.getAttribute("max"))];
  // The thumb is 16 px wide, so its centre runs from 8 px in to 8 px short of the track's end.
  const thumbAt = (v: number) => box.x + 8 + ((v - min) / (max - min)) * (box.width - 16);
  const y = box.y + box.height / 2;
  await page.mouse.move(thumbAt(Number(await slider.inputValue())), y, { steps: 20 });
  await page.waitForTimeout(300);
  await page.mouse.down();
  await page.mouse.move(thumbAt(value), y, { steps: 30 });
  await page.mouse.up();
  for (let tries = 0; tries < 3 && Number(await slider.inputValue()) !== value; tries += 1) {
    await page.keyboard.press(Number(await slider.inputValue()) < value ? "ArrowRight" : "ArrowLeft");
  }
  await expect(slider).toHaveValue(String(value));
}

/** Clicks into a field and types into it at a person's pace. */
async function type(page: Page, field: Locator, text: string) {
  await press(page, field);
  await field.pressSequentially(text, { delay: 70 });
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
  const started = Date.now();

  // The jar rises to its first peak and the phone notice arrives.
  await page.goto(PAGE);
  await page.mouse.move(1180, 700);
  await risen(page);
  await pause(2200);

  // A warmer kitchen and a bigger feed: the forecast answers each change.
  await slide(page, page.getByLabel("Kitchen temperature"), 27);
  await pause(1600);
  await press(page, page.getByText("1:5:5", { exact: true }));
  await expect(page.locator("output")).toHaveText(/^At 27\s°C, fed 1:5:5,/);
  await pause(2800);

  // Down through how it works and the details.
  await page.mouse.move(1180, 420, { steps: 15 });
  await toTopSmoothly(page, page.getByRole("heading", { name: "How it works" }));
  await pause(2200);
  await toTopSmoothly(page, page.getByRole("heading", { name: "The details" }));
  await pause(2400);

  // One of the questions.
  const question = page.getByText("How does it know it's the peak?");
  await toTopSmoothly(page, page.getByRole("heading", { name: "Questions" }));
  await pause(800);
  await press(page, question);
  await expect(page.getByText("It measures the starter's height once a minute.", { exact: false })).toBeVisible();
  await pause(3000);

  // The waitlist: a mistyped email is caught when the visitor moves on, and the message goes once it's fixed.
  await toTopSmoothly(page, waitlist(page));
  await pause(600);
  await type(page, page.getByLabel("First name"), "Maya");
  const email = page.getByLabel("Email");
  await type(page, email, "maya@example,com");
  const jar = page.getByLabel("Your jar");
  await hover(page, jar);
  await jar.focus();
  await jar.selectOption({ label: "Wide mouth (86 mm)" });
  await expect(page.getByText("Enter an email address like name@example.com.")).toBeVisible();
  await pause(2000);
  await press(page, email);
  await email.press("End");
  // The caret goes just past the comma, to swap it for a full stop.
  for (let i = 0; i < 3; i += 1) await email.press("ArrowLeft");
  await pause(300);
  await email.press("Backspace");
  await email.pressSequentially(".", { delay: 70 });
  await expect(page.getByText("Enter an email address like name@example.com.")).toHaveCount(0);
  await pause(900);
  await press(page, page.getByRole("radio", { name: "Every week" }));
  await pause(600);
  await press(page, join(page));
  await expect(page.getByRole("heading", { name: "You're on the list, Maya." })).toBeVisible();
  await page.mouse.move(1180, 640, { steps: 15 });
  await pause(3800);

  const took = Date.now() - started;
  await context.close();
  expect(took, "the video's length in ms").toBeGreaterThanOrEqual(30_000);
  expect(took, "the video's length in ms").toBeLessThanOrEqual(45_000);
  if (!video) throw new Error("The context recorded no video.");
  await video.saveAs(`${OUT}/demo.webm`);
});

/** Scrolls so `target` sits near the top of the window, in wheel-sized steps the video can follow. */
async function toTopSmoothly(page: Page, target: Locator, gap = 24) {
  const distance = await target.evaluate((el, space) => el.getBoundingClientRect().top - space, gap);
  const step = 60 * Math.sign(distance);
  for (let moved = 0; Math.abs(moved) < Math.abs(distance); moved += step) {
    const left = distance - moved;
    await page.mouse.wheel(0, Math.abs(left) < Math.abs(step) ? left : step);
    await page.waitForTimeout(40);
  }
}
