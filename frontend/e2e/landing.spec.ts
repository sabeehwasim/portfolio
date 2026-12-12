import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Each run saves five sign-ups (a preview counts them against its network's 10 an hour). The addresses are new each
// run, so a run never meets the last one's rows on a shared database.
const PAGE = "/landing/demo";
const freshEmail = () => `maya.${crypto.randomUUID().slice(0, 8)}@example.com`;

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(() => {
  expect(errors, "the browser logged errors").toEqual([]);
});

async function fillIn(page: Page, email: string) {
  await page.getByLabel("First name").fill("Maya");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Your jar").selectOption({ label: "Wide mouth (86 mm)" });
  await page.getByRole("radio", { name: "Every week" }).check();
}

const join = (page: Page) => page.getByRole("button", { name: "Join the waitlist" }).click();

test("the launch page loads cleanly and the forecast answers", async ({ page }) => {
  await page.goto(PAGE);
  await expect(page).toHaveTitle("Leavenly launch page demo | Sabeeh Wasim");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Bake when your starter peaks, not when you guess.",
  );
  await page.getByLabel("Kitchen temperature").fill("26");
  await page.getByText("1:2:2", { exact: true }).click();
  await expect(page.locator("output")).toHaveText(
    "At 26 °C, fed 1:2:2, your starter should peak in about 5 h 30 min at 2.3× its height.",
  );
  await expect(page.getByText("Your starter peaked at 2.3× after 5 h 30 min. Time to bake.")).toBeVisible();
});

test("the waitlist catches mistakes, then saves", async ({ page }) => {
  await page.goto(PAGE);
  await join(page);
  for (const message of [
    "Enter your first name.",
    "Enter your email address.",
    "Choose your jar.",
    "Choose how often you bake.",
  ]) {
    await expect(page.getByText(message)).toBeVisible();
  }
  await expect(page.getByLabel("First name")).toBeFocused();

  await fillIn(page, freshEmail());
  await join(page);
  const confirmation = page.getByRole("heading", { name: "You're on the list, Maya." });
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toBeFocused();
  await expect(page.getByText("This is a demo: no email is sent, and sign-ups are deleted within a day.")).toBeVisible();
});

test("a second sign-up with the same email in the same browser is already on the list", async ({ page }) => {
  const email = freshEmail();
  await page.goto(PAGE);
  await fillIn(page, email);
  await join(page);
  await expect(page.getByRole("heading", { name: "You're on the list, Maya." })).toBeVisible();

  await page.getByRole("link", { name: "Sign up someone else" }).click();
  await fillIn(page, email);
  await join(page);
  await expect(page.getByRole("heading", { name: "You're already on the list, Maya." })).toBeVisible();
});

test("another browser with an email already on the list isn't told so", async ({ page, newVisitor }) => {
  const email = freshEmail();
  await page.goto(PAGE);
  await fillIn(page, email);
  await join(page);
  await expect(page.getByRole("heading", { name: "You're on the list, Maya." })).toBeVisible();

  const other = await (await newVisitor()).newPage();
  await other.goto(PAGE);
  await fillIn(other, email);
  await join(other);
  await expect(other.getByRole("heading", { name: "You're on the list, Maya." })).toBeVisible();
});

test("reduced motion shows the peak at once", async ({ page }) => {
  // The page's clock stands still, so the first rise never moves: only skipping it can show the peak. (A deadline
  // after load instead raced the page's start-up on a busy machine.)
  await page.clock.install({ time: new Date("2026-12-12T08:00:00") });
  await page.clock.pauseAt(new Date("2026-12-12T08:00:01"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PAGE);
  await expect(page.getByText("Time to bake.", { exact: false })).toBeVisible();
});

test("fits a 360 px screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(PAGE);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(360);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the form posts, keeps what was typed when it's refused, and starts over", async ({ page }) => {
    await page.goto(PAGE);
    // The browser's own email check lets this through; the server's doesn't.
    await fillIn(page, "maya@example");
    await page.getByLabel("Anything you'd like it to do?").fill("Peak alerts");
    await join(page);
    await expect(page.getByText("Enter an email address like name@example.com.")).toBeVisible();
    // The answer comes from the form's own address, so the start-over link below is a different page.
    await expect(page).toHaveURL(/\/landing\/demo\?sent#waitlist$/);
    await expect(page.getByLabel("First name")).toHaveValue("Maya");
    await expect(page.getByLabel("Email")).toHaveValue("maya@example");
    await expect(page.getByLabel("Your jar")).toHaveValue("wide");
    await expect(page.getByRole("radio", { name: "Every week" })).toBeChecked();
    await expect(page.getByLabel("Anything you'd like it to do?")).toHaveValue("Peak alerts");
    await expect(page.getByText("289 characters left")).toBeVisible();

    await page.getByLabel("Email").fill(freshEmail());
    await join(page);
    await expect(page.getByRole("heading", { name: "You're on the list, Maya." })).toBeVisible();
    await page.getByRole("link", { name: "Sign up someone else" }).click();
    await expect(page).toHaveURL(/\/landing\/demo#waitlist$/);
    await expect(page.getByLabel("First name")).toHaveValue("");
  });
});
