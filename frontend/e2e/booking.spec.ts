import { createHmac, randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { EXPIRED_TITLE, TAKEN_MESSAGE } from "../features/booking/copy";
import { expect, test } from "./fixtures";

// Each test that opens the demo spends one of the visitor network's ten starts an hour (the main flow two, with its
// reset); on a preview every test shares one network, so this file spends six.

const views = (page: Page) => page.getByRole("navigation", { name: "View as" });
const sentEmails = (page: Page) => page.getByRole("link", { name: /^Sent emails/ });
const missing = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "We couldn't find that booking in your demo copy" });

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

/** Nothing left loading: no placeholders. */
async function settled(page: Page) {
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
}

async function openDemo(page: Page) {
  await page.goto("/booking/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(page.getByRole("heading", { name: "Choose a service" })).toBeVisible();
}

type Chosen = { date: string; start: string; openDates: string[]; timesUrl: string };

/**
 * From the first step to the details: a cut and finish with anyone available or with the first stylist listed, on
 * the week's freest day, at its first free time.
 */
async function toDetails(page: Page, who: "any" | "first stylist"): Promise<Chosen> {
  await page.getByRole("link", { name: /^Cut and finish/ }).click();
  await expect(page.getByRole("heading", { name: "Choose a stylist" })).toBeVisible();
  if (who === "any") await page.getByRole("link", { name: /^Anyone available/ }).click();
  else await page.locator('main a[href*="stylist="]:not([href*="stylist=any"])').first().click();
  await expect(page.getByRole("heading", { name: "Choose a time" })).toBeVisible();

  const days = page.getByRole("list", { name: "Days" }).getByRole("link");
  const found = await days.evaluateAll((links) =>
    links.map((link) => ({
      date: new URL((link as HTMLAnchorElement).href).searchParams.get("date") ?? "",
      free: Number(/(\d+) free time/.exec(link.getAttribute("aria-label") ?? "")?.[1] ?? 0),
    })),
  );
  const freest = found.reduce((best, day) => (day.free > best.free ? day : best));
  await days.nth(found.indexOf(freest)).click();
  await expect(page).toHaveURL(new RegExp(`date=${freest.date}`));
  const timesUrl = page.url();

  await page.getByRole("group").first().getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
  const start = new URL(page.url()).searchParams.get("start") ?? "";
  expect(start, "the details step's start").not.toBe("");
  return { date: freest.date, start, openDates: found.map((day) => day.date), timesUrl };
}

async function fillDetails(page: Page, name: string) {
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("textbox", { name: "Email" }).fill(`${name.toLowerCase().replace(" ", ".")}@example.com`);
}

/** Confirms the details step and returns the new booking's reference. */
async function book(page: Page, name: string): Promise<string> {
  await fillDetails(page, name);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "You're booked" })).toBeVisible();
  const ref = /\/bookings\/([^/?#]+)/.exec(page.url())?.[1] ?? "";
  expect(ref, "the booked page's reference").not.toBe("");
  return ref;
}

test("main flow", async ({ page }) => {
  // Nothing from the start to the reset may log an error in the browser.
  const errors = collectErrors(page);

  // A customer books a cut and finish with whoever is free.
  await openDemo(page);
  const chosen = await toDetails(page, "any");
  const ref = await book(page, "Wren Castellano");
  // Next keeps the details step's page, with its summary, mounted but hidden: the booking card is the visible one.
  const stylistRow = page.locator("dt", { hasText: "Stylist" }).filter({ visible: true });
  const stylist = await stylistRow.locator("xpath=following-sibling::dd").innerText();
  expect(stylist, "the stylist Anyone available chose").not.toMatch(/^(Anyone available)?$/);

  // The confirmation it sent.
  await sentEmails(page).click();
  const confirmation = page.getByRole("heading", { name: "Your Fernlow booking is confirmed", level: 2 });
  await expect(confirmation).toBeVisible();
  await expect(page.getByText(ref).first()).toBeVisible();

  // Staff find it on that day's calendar and move it.
  await views(page).getByRole("link", { name: "Staff" }).click();
  await expect(page.getByRole("list", { name: "This week" })).toBeVisible();
  await page.getByLabel("Go to a date").fill(chosen.date);
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`date=${chosen.date}`));
  await page.getByRole("link", { name: /Wren Castellano/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Wren Castellano" })).toBeVisible();
  await page.getByRole("link", { name: "Move", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Move appointment" })).toBeVisible();
  const times = page.getByRole("group").getByRole("link");
  const starts = await times.evaluateAll((links) =>
    links.map((link) => new URL((link as HTMLAnchorElement).href).searchParams.get("start")),
  );
  await times.nth(Math.max(0, starts.findIndex((start) => start !== chosen.start))).click();
  await expect(page.getByRole("heading", { name: "Confirm the new time" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm move" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Appointment moved." })).toBeVisible();

  // The customer was sent a "changed" email.
  await sentEmails(page).click();
  await expect(page.getByRole("heading", { name: "Your Fernlow booking has changed", level: 2 })).toBeVisible();

  // The owner closes another open day, and the booking steps show it closed.
  const closed = chosen.openDates.find((date) => date !== chosen.date)!;
  await views(page).getByRole("link", { name: "Admin" }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Opening hours" }).click();
  await expect(page.getByRole("heading", { name: "Opening hours", level: 2 })).toBeVisible();
  await page.locator("#closure-date-studio").fill(closed);
  await page.getByRole("button", { name: "Close that day" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Closed on" })).toBeVisible();
  const closedDay = new URL(chosen.timesUrl);
  closedDay.searchParams.set("date", closed);
  await page.goto(closedDay.pathname + closedDay.search);
  await expect(page.getByText(/^The studio is closed on /)).toBeVisible();

  // The customer cancels from the email's link.
  await sentEmails(page).click();
  await expect(page.getByRole("heading", { name: "Your Fernlow booking has changed", level: 2 })).toBeVisible();
  await page.getByRole("link", { name: "Change or cancel" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your booking" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Booking cancelled." })).toBeVisible();
  await sentEmails(page).click();
  await expect(page.getByRole("heading", { name: "Your Fernlow booking is cancelled", level: 2 })).toBeVisible();

  // Reset: a fresh copy without the visitor's booking or emails.
  await views(page).getByRole("link", { name: "Admin" }).click();
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("dialog", { name: "Reset the demo data?" }).getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("heading", { name: "Choose a service" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sent emails", exact: true })).toBeVisible();
  await page.goto(`/booking/demo/bookings/${ref}`);
  await expect(missing(page)).toBeVisible();

  expect(errors).toEqual([]);
});

test("two tabs racing for one time: one is booked, the other is told it has gone", async ({ page }) => {
  await openDemo(page);
  await toDetails(page, "first stylist");
  const other = await page.context().newPage();
  await other.goto(page.url());
  await expect(other.getByRole("heading", { name: "Your details" })).toBeVisible();
  await fillDetails(page, "Tamsin Holloway");
  await fillDetails(other, "Odile Marchetti");

  await Promise.all([
    page.getByRole("button", { name: "Confirm booking" }).click(),
    other.getByRole("button", { name: "Confirm booking" }).click(),
  ]);
  const booked = (tab: Page) => tab.getByRole("heading", { name: "You're booked" });
  const gone = (tab: Page) => tab.getByText(TAKEN_MESSAGE).first();
  for (const tab of [page, other]) await expect(booked(tab).or(gone(tab))).toBeVisible();
  const winners = [await booked(page).isVisible(), await booked(other).isVisible()];
  expect(winners.filter(Boolean), "tabs that booked").toHaveLength(1);

  // The other tab is back at that day's times, still free, with what it typed kept for the next try.
  const loser = winners[0] ? other : page;
  await expect(loser.getByRole("heading", { name: "Choose a time" })).toBeVisible();
  await expect(gone(loser)).toBeVisible();
  await loser.getByRole("group").first().getByRole("link").first().click();
  const typed = winners[0] ? "Odile Marchetti" : "Tamsin Holloway";
  await expect(loser.getByRole("textbox", { name: "Name" })).toHaveValue(typed);
});

test("two visitors don't see each other's bookings or emails", async ({ page, newVisitor }) => {
  await openDemo(page);
  const chosen = await toDetails(page, "any");
  const ref = await book(page, "Wren Castellano");

  const other = await (await newVisitor()).newPage();
  await openDemo(other);
  await expect(other.getByRole("link", { name: "Sent emails", exact: true })).toBeVisible();
  await other.goto("/booking/demo/emails");
  await expect(other.getByRole("list", { name: "Emails" })).toBeVisible();
  await expect(other.getByText("Wren Castellano")).toHaveCount(0);
  await other.goto(`/booking/demo/calendar?date=${chosen.date}`);
  await expect(other.getByRole("list", { name: "This week" })).toBeVisible();
  await expect(other.getByRole("link", { name: /Wren Castellano/ })).toHaveCount(0);
  await other.goto(`/booking/demo/bookings/${ref}`);
  await expect(missing(other)).toBeVisible();

  // The first visitor still has theirs.
  await page.goto(`/booking/demo/bookings/${ref}`);
  await expect(page.getByRole("heading", { level: 1, name: "Your booking" })).toBeVisible();
});

test("demo pages fit a 360px phone", async ({ page }) => {
  // About twenty page loads and a booking: on a fresh preview that can take the whole default 30 seconds.
  test.slow();
  await page.setViewportSize({ width: 360, height: 800 });
  const fits = async (what: string) => {
    await settled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), what).toBeLessThanOrEqual(360);
  };
  const visit = async (path: string) => {
    await page.goto(path);
    await fits(path);
  };

  await visit("/booking/demo");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await expect(page.getByRole("heading", { name: "Choose a service" })).toBeVisible();
  await fits("the service step");
  const chosen = await toDetails(page, "any");
  const details = page.url();
  const stylists = new URL(chosen.timesUrl);
  stylists.search = `?service=${stylists.searchParams.get("service")}`;
  await visit(stylists.pathname + stylists.search);
  await visit(chosen.timesUrl);
  await visit(details);
  const ref = await book(page, "Wren Castellano");
  await fits("the booked page");

  const firstHref = (prefix: string) =>
    page.locator(`a[href^="${prefix}"]:not([href$="/new"])`).first().getAttribute("href");
  await visit("/booking/demo/settings");
  const service = await firstHref("/booking/demo/settings/services/");
  await visit("/booking/demo/settings/staff");
  const stylist = await firstHref("/booking/demo/settings/staff/");
  await visit("/booking/demo/emails");
  const email = await firstHref("/booking/demo/emails/");
  for (const path of [
    `/booking/demo/bookings/${ref}/change`,
    "/booking/demo/calendar",
    `/booking/demo/calendar?date=${chosen.date}`,
    `/booking/demo/calendar/${ref}`,
    `/booking/demo/calendar/${ref}/move`,
    "/booking/demo/settings/services/new",
    service!,
    "/booking/demo/settings/staff/new",
    stylist!,
    "/booking/demo/settings/hours",
    email!,
    "/booking/demo/bookings/ZZZZZZ",
  ]) {
    await visit(path);
  }
});

test("a sub-page without a copy goes to the start card", async ({ page }) => {
  await page.goto("/booking/demo/calendar");
  await expect(page).toHaveURL(/\/booking\/demo$/);
  await expect(page.getByRole("button", { name: "Open the demo" })).toBeVisible();
});

test("a stale copy shows the expired card, which starts a new one", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local test secret");
  const id = randomUUID();
  const signature = createHmac("sha256", "e2e-only-secret").update(id).digest("base64url");
  await page
    .context()
    .addCookies([{ name: "fernlow_demo", value: `${id}.${signature}`, domain: "localhost", path: "/booking" }]);

  await page.goto("/booking/demo");
  await expect(page.getByRole("heading", { name: EXPIRED_TITLE })).toBeVisible();
  await page.getByRole("button", { name: "Start a new copy" }).click();
  await expect(page.getByRole("heading", { name: "Choose a service" })).toBeVisible();
});
