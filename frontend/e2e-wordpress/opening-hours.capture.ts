import { mkdirSync } from "node:fs";
import { type Browser, type BrowserContext, expect, type Page, type Route, test } from "@playwright/test";
import { drawPointer, hover, press } from "../e2e/capture/pointer";
import { BAKERY_WEEK, bakery, london, saveSettings, SETTINGS, STATUS, visitor } from "./site";

// The WordPress plugin's overview pictures and video, on the local WordPress set up as the demo's bakery:
// `npm run capture:wordpress-plugin`, then `npm run make-mp4 -- public/media/wordpress-plugin/demo.webm`. The video
// makes today a late opening, so it runs on a day the bakery opens, between its opening time and 21:45 in London.
const OUT = "public/media/wordpress-plugin";
const LATE = "22:00";
const LAPTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

/** A browser at a size, one image pixel to each CSS pixel. */
function browse(browser: Browser, baseURL: string, viewport: { width: number; height: number }, extra = {}) {
  return browser.newContext({ baseURL, viewport, deviceScaleFactor: 1, ...extra });
}

/** Every animation that ends has ended, and the fonts are in. */
async function settled(page: Page) {
  await page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    );
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
}

/** Scrolls the page by `distance` in wheel-sized steps the video can follow. */
async function wheel(page: Page, distance: number) {
  const step = 60 * Math.sign(distance);
  for (let moved = 0; Math.abs(moved) < Math.abs(distance); moved += step) {
    const left = distance - moved;
    await page.mouse.wheel(0, Math.abs(left) < Math.abs(step) ? left : step);
    await page.waitForTimeout(40);
  }
}

type Answer = { status: number; headers: Record<string, string>; body: Buffer };

/** What the server answers for a path, in this browser's session, to show later without asking again. */
async function ask(context: BrowserContext, path: string): Promise<Answer> {
  const response = await context.request.get(path);
  expect(response.ok(), path).toBe(true);
  const headers = { ...response.headers() };
  for (const name of ["content-encoding", "content-length", "transfer-encoding", "set-cookie"]) delete headers[name];
  return { status: response.status(), headers, body: await response.body() };
}

const answer = (route: Route, { status, headers, body }: Answer) => route.fulfill({ status, headers, body });

test("screenshots", async ({ browser, baseURL }) => {
  // The bakery's page as a visitor sees it, without WordPress's admin bar, on a laptop and on a phone.
  for (const [name, viewport] of [
    ["page", LAPTOP],
    ["phone", PHONE],
  ] as const) {
    const context = await browse(browser, baseURL!, viewport);
    await visitor(context, baseURL!);
    const page = await context.newPage();
    await page.goto("/visit-us/");
    await expect(page.locator(".sw-open-now").first()).toBeVisible();
    await expect(page.locator("#wpadminbar")).toHaveCount(0);
    // The badge asks the status endpoint again as the page loads.
    await page.waitForLoadState("networkidle");
    await settled(page);
    if (viewport === PHONE) {
      // The theme keeps a search button in the screen's bottom corner, over whatever is under it. On a phone that's
      // the week's last day: scroll until the day sits above the button.
      await page.evaluate(() => {
        let floating = document.elementFromPoint(innerWidth - 30, innerHeight - 30);
        while (floating && !["fixed", "sticky"].includes(getComputedStyle(floating).position)) {
          floating = floating.parentElement;
        }
        const lastDay = [...(document.querySelector(".sw-opening-hours__week")?.querySelectorAll("tr") ?? [])].at(-1);
        if (!floating || !lastDay) return;
        const overlap = lastDay.getBoundingClientRect().bottom - floating.getBoundingClientRect().top;
        if (overlap > -16) scrollBy(0, overlap + 16);
      });
      await settled(page);
    }
    await page.screenshot({ path: `${OUT}/${name}.png` });
    await context.close();
  }

  // The owner's side: Settings, Opening hours, then the Visit us page in the editor with the hours block's options.
  const context = await browse(browser, baseURL!, LAPTOP);
  try {
    const page = await context.newPage();
    await page.goto(SETTINGS);
    await expect(page.getByRole("heading", { level: 1, name: "Opening hours" })).toBeVisible();
    await settled(page);
    await page.screenshot({ path: `${OUT}/settings.png` });

    await page.addLocatorHandler(page.getByRole("dialog", { name: "Welcome to the editor" }), async (dialog) => {
      await dialog.getByRole("button", { name: "Close" }).click();
    });
    const [visitUs] = (await (await page.request.get("/wp-json/wp/v2/pages?slug=visit-us&_fields=id")).json()) as {
      id: number;
    }[];
    await page.goto(`/wp-admin/post.php?post=${visitUs.id}&action=edit`);
    const canvas = page.frameLocator('iframe[name="editor-canvas"]');
    await canvas.getByRole("table", { name: "Opening hours" }).click();
    await expect(page.getByLabel("Show special days")).toBeVisible();
    await expect(page.getByLabel("Highlight today")).toBeVisible();
    // Off the canvas, so no block shows a hover outline.
    await page.mouse.move(1140, 760);
    await page.waitForTimeout(500);
    await settled(page);
    await page.screenshot({ path: `${OUT}/editor.png` });
  } finally {
    await context.close();
  }
});

test("video", async ({ browser, baseURL }, testInfo) => {
  const now = london();
  const today = BAKERY_WEEK.find((day) => day.day === now.weekday);
  if (!today || now.time < today.opens || now.time >= "21:45") {
    throw new Error(
      `The video makes today a late opening until ${LATE}: run it on a day the bakery opens, between its opening time and 21:45 London time. It's ${now.weekday} ${now.time} there.`,
    );
  }

  const context = await browse(browser, baseURL!, LAPTOP, { recordVideo: { dir: testInfo.outputPath("video"), size: LAPTOP } });
  try {
    // What the server answers before the change and after it, asked ahead. Here WordPress runs in PHP compiled to
    // WebAssembly and takes seconds over each page, where a web host answers at once; the video shows each answer
    // as soon as the browser asks for it. The change is saved for real, through the settings page's own form.
    const before = {
      visit: await ask(context, "/visit-us/"),
      status: await ask(context, STATUS),
      settings: await ask(context, SETTINGS),
    };
    const helper = await context.newPage();
    const saved = await saveSettings(helper, {
      ...bakery(now.date),
      [`sw_opening_hours[week][${today.key}][ranges][0][to]`]: LATE,
    });
    await helper.close();
    const after = { visit: await ask(context, "/visit-us/"), status: await ask(context, STATUS) };
    const message = (status: Answer) => (JSON.parse(status.body.toString("utf8")) as { message: string }).message;
    expect(message(after.status)).toBe(`Open now · closes at ${LATE}`);

    await context.addInitScript(drawPointer);
    const page = await context.newPage();
    const video = page.video();
    let changed = false;
    await page.route(
      (url) => url.pathname === "/visit-us/",
      (route) => answer(route, changed ? after.visit : before.visit),
    );
    await page.route(
      (url) => url.pathname === STATUS,
      (route) => answer(route, changed ? after.status : before.status),
    );
    await page.route(
      (url) => url.pathname + url.search === SETTINGS,
      (route) => answer(route, before.settings),
    );
    // The settings form posts here, and WordPress redirects to the page it shows after saving. That page comes
    // straight back instead: the browser follows a redirect without asking these routes about where it leads.
    await page.route(
      (url) => url.pathname === "/wp-admin/options.php",
      (route) => {
        changed = true;
        return route.fulfill({ status: 200, contentType: "text/html; charset=UTF-8", body: saved });
      },
    );

    const pause = (ms: number) => page.waitForTimeout(ms);
    const badge = page.locator(".sw-open-now").first();
    const todayRow = page.locator('.sw-opening-hours__week [aria-current="date"]').first();
    const started = Date.now();

    // The bakery's page, with today's hours and whether it's open now.
    await page.goto("/visit-us/");
    await expect(badge).toHaveText(message(before.status));
    await settled(page);
    await page.mouse.move(980, 560, { steps: 8 });
    await pause(2600);
    await hover(page, badge);
    await pause(2000);
    await hover(page, todayRow);
    await pause(2000);

    // Settings, Opening hours: today closes later. The browser shows a time field in the clock of the computer it
    // runs on, 12 or 24 hours, so the owner steps the hour up from the keyboard, which works the same in both: the
    // bakery closes on the hour, so the hour is all that changes.
    await page.goto(SETTINGS);
    await settled(page);
    await pause(1800);
    const closes = page.getByLabel(`${today.day}: closes at`, { exact: true });
    await hover(page, closes);
    const field = await closes.boundingBox();
    if (!field) throw new Error(`No closing time field for ${today.day}.`);
    // On the field's hour.
    await page.mouse.click(field.x + 16, field.y + field.height / 2);
    for (let hour = Number(today.closes.slice(0, 2)); hour < Number(LATE.slice(0, 2)); hour++) {
      await page.keyboard.press("ArrowUp");
      await pause(250);
    }
    await expect(closes).toHaveValue(LATE);
    await pause(1800);

    // Down past the special days to Save Changes.
    const save = page.getByRole("button", { name: "Save Changes" });
    await wheel(page, await save.evaluate((button) => button.getBoundingClientRect().top - innerHeight * 0.65));
    await pause(600);
    await press(page, save);
    await expect(page.getByText("Settings saved.")).toBeVisible();
    await expect(closes).toHaveValue(LATE);
    await settled(page);
    await pause(2000);
    await hover(page, closes);
    await pause(2000);

    // The bakery's page again: open now, until the new closing time.
    await page.goto("/visit-us/");
    await expect(badge).toHaveText(`Open now · closes at ${LATE}`);
    await settled(page);
    await pause(1500);
    await hover(page, badge);
    await pause(2300);
    await hover(page, todayRow);
    await pause(3000);

    const took = Date.now() - started;
    await page.close();
    expect(took, "the video's length in ms").toBeGreaterThanOrEqual(30_000);
    expect(took, "the video's length in ms").toBeLessThanOrEqual(45_000);
    if (!video) throw new Error("The page recorded no video.");
    await video.saveAs(`${OUT}/demo.webm`);
  } finally {
    await context.close();
  }
});
