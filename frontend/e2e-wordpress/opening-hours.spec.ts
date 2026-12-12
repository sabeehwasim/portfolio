import { expect, test, type Page } from "@playwright/test";

/**
 * The Opening Hours plugin in a real WordPress (see playwright.wordpress.config.ts), set up as the demo's bakery:
 * the Visit us page, the settings page, the status endpoint and the block editor. Every test starts from the
 * bakery's settings, saved the way the settings page saves them.
 */

const SETTINGS = "/wp-admin/options-general.php?page=sw-opening-hours";
const STATUS = "/wp-json/opening-hours/v1/status";
const STATUS_REQUEST = /\/opening-hours\/v1\/status/;
const OPEN_OR_CLOSED = /^(Open now|Closed)/;

type JsonLd = {
  "@type": string;
  name: string;
  openingHoursSpecification: { dayOfWeek: string; opens: string; closes: string }[];
  specialOpeningHoursSpecification: Record<string, string>[];
};

/** The date, weekday and time in London, the site's timezone, whatever the machine's. */
function london(at = new Date()): { date: string; weekday: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      weekday: "long",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: parts.weekday,
    time: `${parts.hour}:${parts.minute}`,
  };
}

/** The YYYY-MM-DD date some days after another. */
function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** For tests that depend on today: close to midnight, today would change under them. */
function skipNearMidnight() {
  test.skip(london().time >= "23:50", "Too close to midnight in London: today would change during the test.");
}

/** The bakery's settings, as the demo's blueprint saves them, in the settings form's field names. */
function bakery(today: string): Record<string, string> {
  const fields: Record<string, string> = {
    "sw_opening_hours[business_name]": "",
    "sw_opening_hours[business_type]": "Bakery",
    "sw_opening_hours[structured_data]": "1",
  };
  const week: [string, string, string][] = [
    ["tue", "07:30", "16:00"],
    ["wed", "07:30", "16:00"],
    ["thu", "07:30", "16:00"],
    ["fri", "07:30", "16:00"],
    ["sat", "08:00", "14:00"],
    ["sun", "09:00", "13:00"],
  ];
  for (const [day, from, to] of week) {
    fields[`sw_opening_hours[week][${day}][open]`] = "1";
    fields[`sw_opening_hours[week][${day}][ranges][0][from]`] = from;
    fields[`sw_opening_hours[week][${day}][ranges][0][to]`] = to;
  }
  fields["sw_opening_hours[special][0][date]"] = addDays(today, 3);
  fields["sw_opening_hours[special][0][label]"] = "Oven repairs";
  fields["sw_opening_hours[special][1][date]"] = addDays(today, 10);
  fields["sw_opening_hours[special][1][label]"] = "Late opening for the street fair";
  fields["sw_opening_hours[special][1][open]"] = "1";
  fields["sw_opening_hours[special][1][from]"] = "07:30";
  fields["sw_opening_hours[special][1][to]"] = "20:00";
  return fields;
}

/** Posts settings with the settings page's own nonce, and checks WordPress saved them. */
async function saveSettings(page: Page, fields: Record<string, string>) {
  await page.goto(SETTINGS);
  const hidden = await page
    .locator('form[action="options.php"] input[type="hidden"]')
    .evaluateAll((inputs) => inputs.map((input) => [(input as HTMLInputElement).name, (input as HTMLInputElement).value]));
  const response = await page.request.post("/wp-admin/options.php", {
    form: { ...Object.fromEntries(hidden), ...fields },
  });
  expect(response.ok()).toBe(true);
  const html = await response.text();
  expect(html).toContain("Settings saved.");
  expect(html).not.toContain("setting-error-sw-opening-hours-");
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
  // An answer the bakery never gives, so the badge can only have it from the endpoint.
  await page.route(STATUS_REQUEST, (route) =>
    route.fulfill({ json: { open: true, message: "Open now · closes at 21:15" } }),
  );
  await page.goto("/visit-us/");
  await expect(badge(page)).toHaveText("Open now · closes at 21:15");
  await expect(badge(page)).toHaveClass(/is-open/);

  // When the endpoint can't be reached, the badge keeps the text the page came with.
  await page.unroute(STATUS_REQUEST);
  await page.route(STATUS_REQUEST, (route) => route.abort());
  const failed = page.waitForEvent("requestfailed", (request) => STATUS_REQUEST.test(request.url()));
  await page.goto("/visit-us/");
  await failed;
  await expect(badge(page)).toHaveText((await status(page)).message);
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
});

test("a mistake is named, nothing is saved, and the form keeps what was typed", async ({ page }) => {
  const before = await status(page);
  await page.goto(SETTINGS);
  const opens = page.getByLabel("Tuesday: opens at", { exact: true });
  const closes = page.getByLabel("Tuesday: closes at", { exact: true });
  await opens.fill("09:00");
  await closes.fill("09:00");
  await saveForm(page);

  await expect(page.getByText("Tuesday: the closing time is the same as the opening time.")).toBeVisible();
  await expect(page.getByText("Settings saved.")).toHaveCount(0);
  await expect(opens).toHaveValue("09:00");
  await expect(closes).toHaveValue("09:00");
  expect(await status(page)).toEqual(before);

  // What was typed is shown once; the next visit shows what's saved.
  await page.goto(SETTINGS);
  await expect(opens).toHaveValue("07:30");
  await expect(closes).toHaveValue("16:00");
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
