import { type BrowserContext, expect, type Page } from "@playwright/test";

/** Helpers for the local WordPress that the plugin's tests and captures run against. */

export const SETTINGS = "/wp-admin/options-general.php?page=sw-opening-hours";
export const STATUS = "/wp-json/opening-hours/v1/status";
export const HOURS = "/wp-json/opening-hours/v1/hours";

/**
 * Makes a browser a visitor who isn't logged in: it gets the cookie Playground's auto-login sets once it has logged
 * someone in, and no login cookie. Playground's server answers the first request after it starts with a redirect
 * that deletes that cookie, so a request without cookies goes first and takes that answer if it's still to come.
 */
export async function visitor(context: BrowserContext, baseURL: string): Promise<void> {
  const first = await fetch(baseURL, { redirect: "manual" });
  await first.arrayBuffer();
  await context.addCookies([{ name: "playground_auto_login_already_happened", value: "1", url: baseURL }]);
}

/** The date, weekday and time in London, the site's timezone, whatever the machine's. */
export function london(at = new Date()): { date: string; weekday: string; time: string } {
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
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** The bakery's week as the demo's blueprint sets it: each open day's key, name and hours; Monday is closed. */
export const BAKERY_WEEK: { key: string; day: string; opens: string; closes: string }[] = [
  { key: "tue", day: "Tuesday", opens: "07:30", closes: "16:00" },
  { key: "wed", day: "Wednesday", opens: "07:30", closes: "16:00" },
  { key: "thu", day: "Thursday", opens: "07:30", closes: "16:00" },
  { key: "fri", day: "Friday", opens: "07:30", closes: "16:00" },
  { key: "sat", day: "Saturday", opens: "08:00", closes: "14:00" },
  { key: "sun", day: "Sunday", opens: "09:00", closes: "13:00" },
];

/** The bakery's settings, as the demo's blueprint saves them, in the settings form's field names. */
export function bakery(today: string): Record<string, string> {
  const fields: Record<string, string> = {
    "sw_opening_hours[business_name]": "",
    "sw_opening_hours[business_type]": "Bakery",
    "sw_opening_hours[address][street]": "1 Larder Lane",
    "sw_opening_hours[address][locality]": "Exampleton",
    "sw_opening_hours[address][region]": "",
    "sw_opening_hours[address][postcode]": "",
    "sw_opening_hours[address][country]": "GB",
    "sw_opening_hours[structured_data]": "1",
  };
  for (const { key, opens, closes } of BAKERY_WEEK) {
    fields[`sw_opening_hours[week][${key}][open]`] = "1";
    fields[`sw_opening_hours[week][${key}][ranges][0][from]`] = opens;
    fields[`sw_opening_hours[week][${key}][ranges][0][to]`] = closes;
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

/**
 * Posts settings with the settings page's own nonce, checks WordPress saved them, and returns the HTML of the page
 * WordPress showed after saving.
 */
export async function saveSettings(page: Page, fields: Record<string, string>): Promise<string> {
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
  return html;
}
