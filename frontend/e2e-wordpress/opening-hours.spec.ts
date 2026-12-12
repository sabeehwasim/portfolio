import { expect, test, type Page } from "@playwright/test";
import { addDays, bakery, HOURS, london, saveSettings, SETTINGS, STATUS } from "./site";

/**
 * The Opening Hours plugin in a real WordPress (see playwright.wordpress.config.ts), set up as the demo's bakery:
 * the Visit us page, the settings page, the status endpoint and the block editor. Every test starts from the
 * bakery's settings, saved the way the settings page saves them.
 */

const STATUS_REQUEST = /\/opening-hours\/v1\/status/;
const HOURS_REQUEST = /\/opening-hours\/v1\/hours/;
const OPEN_OR_CLOSED = /^(Open now|Closed)/;

type JsonLd = {
  "@type": string;
  name: string;
  address: Record<string, string>;
  openingHoursSpecification: { dayOfWeek: string; opens: string; closes: string }[];
  specialOpeningHoursSpecification: Record<string, string>[];
};

/** For tests that depend on today: close to midnight, today would change under them. */
function skipNearMidnight() {
  test.skip(london().time >= "23:50", "Too close to midnight in London: today would change during the test.");
}

async function status(page: Page): Promise<{ open: boolean; message: string }> {
  return (await page.request.get(STATUS)).json();
}

const badge = (page: Page) => page.locator(".sw-open-now").first();
// The hours block's tables, the first on the Visit us page; the shortcodes' come after them.
const weekTable = (page: Page) => page.getByRole("table", { name: "Opening hours" }).first();
const specialDaysTable = (page: Page) => page.getByRole("table", { name: "Special days" }).first();
const weekRow = (page: Page, day: string) =>
  page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: day, exact: true }) });

async function saveForm(page: Page) {
  await page.getByRole("button", { name: "Save Changes" }).click();
}

test.beforeEach(async ({ page }) => {
  await saveSettings(page, bakery(london().date));
});

test("the Visit us page shows the week with today marked, and the open-now badge", async ({ page }) => {
  skipNearMidnight();
  const today = london().weekday;
  // A day that stays closed: Monday, or Tuesday when today is Monday.
  const closed = today === "Monday" ? "Tuesday" : "Monday";

  await page.goto(SETTINGS);
  await weekRow(page, today).getByRole("checkbox", { name: "Open" }).check();
  await page.getByLabel(`${today}: opens at`, { exact: true }).fill("00:00");
  await page.getByLabel(`${today}: closes at`, { exact: true }).fill("23:59");
  await weekRow(page, closed).getByRole("checkbox", { name: "Open" }).uncheck();
  await saveForm(page);
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await page.goto("/visit-us/");
  await expect(badge(page)).toHaveText("Open now · closes at 23:59");
  await expect(badge(page)).toHaveClass(/is-open/);
  const todayRow = weekTable(page).locator('[aria-current="date"]');
  await expect(todayRow).toHaveCount(1);
  await expect(todayRow).toContainText(today);
  await expect(todayRow).toContainText("00:00–23:59");
  await expect(weekTable(page).getByRole("row").filter({ hasText: closed })).toContainText("Closed");
  await expect(specialDaysTable(page)).toContainText("Oven repairs");
});

test("the badge takes the status endpoint's answer, so a cached page isn't stale", async ({ page }) => {
  // A page with only the badge asks the status endpoint. An answer the bakery never gives, so the badge can only
  // have it from the endpoint.
  await page.route(STATUS_REQUEST, (route) =>
    route.fulfill({ json: { open: true, message: "Open now · closes at 21:15" } }),
  );
  await page.goto("/open-now/");
  await expect(badge(page)).toHaveText("Open now · closes at 21:15");
  await expect(badge(page)).toHaveClass(/is-open/);

  // When the endpoint can't be reached, the badge keeps the text the page came with.
  await page.unroute(STATUS_REQUEST);
  await page.route(STATUS_REQUEST, (route) => route.abort());
  const failed = page.waitForEvent("requestfailed", (request) => STATUS_REQUEST.test(request.url()));
  await page.goto("/open-now/");
  await failed;
  await expect(badge(page)).toHaveText((await status(page)).message);
});

test("the hours on a cached page catch up: today's row and the special days are today's", async ({ page }) => {
  skipNearMidnight();
  // The Visit us page as a cache kept it, from before today became a special day.
  const cached = await (await page.request.get("/visit-us/")).text();
  await page.goto(SETTINGS);
  const blank = page.getByRole("group", { name: "Special day 3" });
  await blank.getByLabel("Date", { exact: true }).fill(london().date);
  await blank.getByLabel("Label", { exact: true }).fill("Stocktake");
  await saveForm(page);
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await page.route(/\/visit-us\/$/, (route) => route.fulfill({ body: cached, contentType: "text/html; charset=UTF-8" }));
  await page.goto("/visit-us/");
  // The block's week and the shortcode's both catch up; the shortcode still leaves out the special days.
  for (const i of [0, 1]) {
    await expect(page.getByRole("table", { name: "Opening hours" }).nth(i).locator('[aria-current="date"]'))
      .toContainText("Stocktake");
  }
  await expect(specialDaysTable(page)).toContainText("Stocktake");
  await expect(page.getByRole("table", { name: "Special days" })).toHaveCount(1);

  // When the hours can't be fetched, the page keeps the ones it came with.
  await page.route(HOURS_REQUEST, (route) => route.abort());
  const failed = page.waitForEvent("requestfailed", (request) => HOURS_REQUEST.test(request.url()));
  await page.goto("/visit-us/");
  await failed;
  await expect(specialDaysTable(page)).toContainText("Oven repairs");
  await expect(specialDaysTable(page)).not.toContainText("Stocktake");
});

test("a page with the badge and the hours asks the server once", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (STATUS_REQUEST.test(request.url()) || HOURS_REQUEST.test(request.url())) asked.push(request.url());
  });
  // The hours endpoint's answer for the badge, changed to one the bakery never gives.
  await page.route(HOURS_REQUEST, async (route) => {
    const response = await route.fetch();
    const body = { ...(await response.json()), open: true, message: "Open now · closes at 21:15" };
    await route.fulfill({ response, json: body });
  });
  await page.goto("/visit-us/");
  await expect(badge(page)).toHaveText("Open now · closes at 21:15");
  await page.waitForLoadState("networkidle");
  // The Visit us page has the badge, the hours block and the hours shortcode, which leaves out the special days.
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatch(HOURS_REQUEST);
  expect(new URL(asked[0]).searchParams.get("variants")).toBe("11,01");
});

test("a page in another language gets its hours back in that language", async ({ page }) => {
  // The French page as a cache kept it, from another day: its hours are swapped for today's.
  await page.route(/\/visit-us\/\?lang=fr$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll(/data-version="[0-9a-f]{32}"/g, 'data-version="stale"');
    await route.fulfill({ response, body });
  });
  await page.goto("/visit-us/?lang=fr");
  const block = page.locator(".sw-opening-hours").first();
  await expect(block).not.toHaveAttribute("data-version", "stale");
  await expect(weekTable(page)).toContainText("lundi");
  await expect(weekTable(page)).not.toContainText("Monday");
});

test("a special day closed today changes the badge", async ({ page }) => {
  skipNearMidnight();
  await page.goto(SETTINGS);
  // The bakery has two special days; the third row is the first blank one.
  const blank = page.getByRole("group", { name: "Special day 3" });
  await blank.getByLabel("Date", { exact: true }).fill(london().date);
  await blank.getByLabel("Label", { exact: true }).fill("Stocktake");
  await saveForm(page);
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await page.goto("/visit-us/");
  await expect(badge(page)).toHaveText(/^Closed today: Stocktake/);
  await expect(badge(page)).toHaveClass(/is-closed/);
  await expect(specialDaysTable(page)).toContainText("Stocktake");
  // The week's row for today gives today's real hours, with the reason, rather than the usual ones.
  const todayRow = weekTable(page).locator('[aria-current="date"]');
  await expect(todayRow).toContainText("Stocktake");
  await expect(todayRow).toContainText("Closed");
});

test("a mistake is named, nothing is saved, and the form keeps what was typed", async ({ page }) => {
  const before = await status(page);
  await page.goto(SETTINGS);
  const opens = page.getByLabel("Tuesday: opens at", { exact: true });
  const closes = page.getByLabel("Tuesday: closes at", { exact: true });
  const street = page.getByLabel("Street address", { exact: true });
  await opens.fill("09:00");
  await closes.fill("09:00");
  await street.fill("2 Larder Lane");
  await saveForm(page);

  await expect(page.getByText("Tuesday: the closing time is the same as the opening time.")).toBeVisible();
  await expect(page.getByText("Settings saved.")).toHaveCount(0);
  await expect(opens).toHaveValue("09:00");
  await expect(closes).toHaveValue("09:00");
  await expect(street).toHaveValue("2 Larder Lane");
  expect(await status(page)).toEqual(before);

  // What was typed is shown once; the next visit shows what's saved.
  await page.goto(SETTINGS);
  await expect(opens).toHaveValue("07:30");
  await expect(closes).toHaveValue("16:00");
  await expect(street).toHaveValue("1 Larder Lane");
  await page.goto("/visit-us/");
  await expect(weekTable(page).getByRole("row").filter({ hasText: "Tuesday" })).toContainText("07:30–16:00");
});

test("the status endpoint answers with open and a message, uncached", async ({ page }) => {
  const response = await page.request.get(STATUS);
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(Object.keys(body).sort()).toEqual(["message", "open"]);
  expect(typeof body.open).toBe("boolean");
  expect(body.message).toMatch(OPEN_OR_CLOSED);
});

test("the hours endpoint answers for each kind of block asked for, and for the badge, uncached", async ({ page }) => {
  const response = await page.request.get(`${HOURS}?variants=11,01`);
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(Object.keys(body).sort()).toEqual(["hours", "message", "open"]);
  expect(body).toMatchObject(await status(page));
  // Each kind: special days shown or not, then today marked or not.
  expect(Object.keys(body.hours).sort()).toEqual(["01", "11"]);
  expect(body.hours["11"].html).toContain('<table class="sw-opening-hours__special">');
  expect(body.hours["01"].html).toContain('<table class="sw-opening-hours__week">');
  expect(body.hours["01"].html).not.toContain("sw-opening-hours__special");
  expect(body.hours["11"].version).toMatch(/^[0-9a-f]{32}$/);
  // Anything else asked for is the block as it comes.
  expect(Object.keys((await (await page.request.get(`${HOURS}?variants=x`)).json()).hours)).toEqual(["11"]);
});

test("the shortcodes work in a classic paragraph", async ({ page }) => {
  await page.goto("/visit-us/");
  // Under the heading come the two shortcodes' output and nothing else: no empty paragraphs around them.
  const after = page.getByRole("heading", { name: "The same, from shortcodes" }).locator("xpath=following-sibling::*");
  await expect(after).toHaveCount(2);
  await expect(after.nth(0).locator(".sw-open-now")).toHaveText(OPEN_OR_CLOSED);
  await expect(after.nth(1).getByRole("table", { name: "Opening hours" })).toBeVisible();
  // special_days="no"
  await expect(after.nth(1).getByRole("table", { name: "Special days" })).toHaveCount(0);
  await expect(page.locator(".sw-open-now")).toHaveCount(2);
});

test("the editor offers the Opening hours block with its options", async ({ page }) => {
  // A new WordPress greets the editor's first visit with a guide: close it whenever it shows.
  await page.addLocatorHandler(page.getByRole("dialog", { name: "Welcome to the editor" }), async (dialog) => {
    await dialog.getByRole("button", { name: "Close" }).click();
  });
  await page.goto("/wp-admin/post-new.php");
  await page.getByRole("button", { name: "Block Inserter", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search" }).fill("Opening hours");
  await page.getByRole("option", { name: "Opening hours" }).click();

  const canvas = page.frameLocator('iframe[name="editor-canvas"]');
  await expect(canvas.getByRole("table", { name: "Opening hours" })).toBeVisible();
  await expect(canvas.getByRole("table", { name: "Special days" })).toBeVisible();
  const specialDays = page.getByLabel("Show special days");
  await expect(specialDays).toBeChecked();
  await expect(page.getByLabel("Highlight today")).toBeChecked();

  await specialDays.uncheck();
  await expect(canvas.getByRole("table", { name: "Special days" })).toHaveCount(0);
  await expect(canvas.getByRole("table", { name: "Opening hours" })).toBeVisible();
});

test("the page tells Google the hours", async ({ page }) => {
  skipNearMidnight();
  const today = london().date;
  await page.goto("/visit-us/");
  const scripts = page.locator('script[type="application/ld+json"]');
  await expect(scripts).toHaveCount(1);
  const data = JSON.parse((await scripts.textContent()) ?? "") as JsonLd;

  expect(data["@type"]).toBe("Bakery");
  expect(data.name).toBe("Larder Lane Bakery (demo)");
  // Google uses a business's hours only with its address.
  expect(data.address).toEqual({
    "@type": "PostalAddress",
    streetAddress: "1 Larder Lane",
    addressLocality: "Exampleton",
    addressCountry: "GB",
  });
  expect(data.openingHoursSpecification.map((day) => day.dayOfWeek)).toEqual(
    ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => `https://schema.org/${day}`),
  );
  expect(data.specialOpeningHoursSpecification).toEqual([
    {
      "@type": "OpeningHoursSpecification",
      validFrom: addDays(today, 3),
      validThrough: addDays(today, 3),
      opens: "00:00",
      closes: "00:00",
    },
    {
      "@type": "OpeningHoursSpecification",
      validFrom: addDays(today, 10),
      validThrough: addDays(today, 10),
      opens: "07:30",
      closes: "20:00",
    },
  ]);
});
