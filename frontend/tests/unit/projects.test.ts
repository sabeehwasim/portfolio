import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PROJECTS, codeUrl, findProject, projectsInGroup, visibleProjects } from "@/lib/projects";
import { SITE } from "@/lib/site";
import { fixtureProjects } from "../fixtures/projects";

const slugs = (list: { slug: string }[]) => list.map((p) => p.slug);

describe("visibleProjects", () => {
  it("shows only live projects in production", () => {
    expect(slugs(visibleProjects("production", fixtureProjects))).toEqual(["main-live", "small-live"]);
  });

  it("shows hidden projects too on previews and in development", () => {
    const all = ["main-live", "main-hidden", "small-live", "small-hidden"];
    expect(slugs(visibleProjects("preview", fixtureProjects))).toEqual(all);
    expect(slugs(visibleProjects("development", fixtureProjects))).toEqual(all);
  });
});

describe("findProject", () => {
  it("does not find hidden projects in production", () => {
    expect(findProject("main-hidden", "production", fixtureProjects)).toBeUndefined();
    expect(findProject("main-live", "production", fixtureProjects)?.slug).toBe("main-live");
  });

  it("finds hidden projects on previews", () => {
    expect(findProject("main-hidden", "preview", fixtureProjects)?.slug).toBe("main-hidden");
  });

  it("returns undefined for unknown slugs", () => {
    expect(findProject("nope", "preview", fixtureProjects)).toBeUndefined();
  });
});

describe("projectsInGroup", () => {
  it("keeps registry order and filters by group and environment", () => {
    expect(slugs(projectsInGroup("main", "preview", fixtureProjects))).toEqual(["main-live", "main-hidden"]);
    expect(slugs(projectsInGroup("small", "production", fixtureProjects))).toEqual(["small-live"]);
  });
});

describe("the project registry", () => {
  it("lists the nine planned projects in order", () => {
    expect(slugs(PROJECTS)).toEqual([
      "dashboard",
      "invoices",
      "booking",
      "scraper",
      "landing",
      "tasks",
      "forms",
      "chrome-extension",
      "wordpress-plugin",
    ]);
  });

  it("uses unique, URL-safe slugs", () => {
    expect(new Set(slugs(PROJECTS)).size).toBe(PROJECTS.length);
    for (const p of PROJECTS) expect(p.slug).toMatch(/^[a-z0-9-]+$/);
  });

  it("gives every main project a problem statement", () => {
    for (const p of PROJECTS.filter((p) => p.group === "main")) expect(p.problem).toBeTruthy();
  });

  it("makes every project live except the form to Google Sheets, which waits for the owner's setup", () => {
    expect(PROJECTS.filter((p) => p.status === "live").map((p) => p.slug)).toEqual([
      "dashboard",
      "invoices",
      "booking",
      "scraper",
      "landing",
      "tasks",
      "chrome-extension",
      "wordpress-plugin",
    ]);
  });

  it("gives the web scraper its screenshot and write-up", () => {
    const scraper = PROJECTS.find((p) => p.slug === "scraper")!;
    expect(scraper.summary).toBe("Collects a practice bookshop's prices and stock into Excel.");
    expect(scraper.tech).toEqual(["Python", "FastAPI"]);
    expect(scraper.actionLabel).toBe("Run it");
    expect(scraper.demoHref).toBe("/scraper/demo");
    expect(scraper.codePath).toBe("backend/app/scraper");
    expect(existsSync(join("..", scraper.codePath))).toBe(true);
    expect(scraper.screenshot).toBe("/media/scraper/done.png");
    expect(existsSync(join("public", scraper.screenshot!))).toBe(true);
    expect(scraper.overview?.problem).toBe(
      "A shop owner copies a competitor's prices and stock into a spreadsheet by hand every week. It eats an afternoon, and one slip puts a wrong price in the sheet.",
    );
    expect(scraper.overview?.built).toBe(
      "A scraper for Books to Scrape, a practice bookshop made for learning web scraping. Pick a category and how many pages, watch each request and each book come in, then download the results as an Excel or CSV file. The same Python code runs from the command line.",
    );
    expect(scraper.overview?.features).toEqual([
      "Shows each request and each book as it arrives, with a progress bar and a Stop button that keeps what's been collected",
      "Opens each book's own page for its stock count and product code, four at a time, and keeps the shop's order",
      "Clean values: prices and ratings as numbers, availability as yes or no, and titles as working links",
      "Excel with a frozen, filterable header, prices in pounds and a sheet that records the run, or CSV that opens cleanly in Excel",
      "Polite to the shop: four requests at a time, one retry when a page fails, and pages kept for an hour so a rerun doesn't ask again",
      "Uses a saved copy when the shop doesn't answer and says so, and stops safely at 5 pages, 100 books or 40 seconds",
    ]);
    expect(scraper.overview?.tech).toEqual([
      "Python",
      "FastAPI",
      "Beautiful Soup",
      "httpx2",
      "XlsxWriter",
      "PostgreSQL",
      "Next.js",
      "TypeScript",
      "pytest",
      "Vitest",
      "Playwright",
    ]);
  });

  it("gives the dashboard its screenshot and write-up", () => {
    const dashboard = PROJECTS.find((p) => p.slug === "dashboard")!;
    expect(dashboard.screenshot).toBe("/media/dashboard/today.png");
    expect(existsSync(join("public", dashboard.screenshot!))).toBe(true);
    expect(dashboard.overview?.problem).toBe(
      "A small online shop keeps orders in one spreadsheet, stock in another and sales in a third. Nobody can see at a glance what needs packing or what's about to sell out.",
    );
    expect(dashboard.overview?.built).toBe(
      "A dashboard that opens on the day's work: orders to pack, products running low and sales this week. Orders and stock live in one database, with search, filters, bulk updates and spreadsheet import and export.",
    );
    expect(dashboard.overview?.features).toHaveLength(6);
    expect(dashboard.overview?.tech).toEqual([
      "Next.js",
      "React",
      "TypeScript",
      "PostgreSQL",
      "Drizzle ORM",
      "Tailwind CSS",
      "Vitest",
      "Playwright",
    ]);
  });

  it("gives the booking system its calendar screenshot, its code folder and its write-up", () => {
    const booking = PROJECTS.find((p) => p.slug === "booking")!;
    expect(booking.screenshot).toBe("/media/booking/calendar.png");
    expect(booking.screenshotAddress).toBe("/booking/demo/calendar");
    expect(existsSync(join("public", booking.screenshot!))).toBe(true);
    expect(booking.codePath).toBe("frontend/features/booking");
    expect(booking.summary).toBe("Customers pick a time, staff see their day.");
    expect(booking.actionLabel).toBe("Book a test appointment");
    expect(booking.overview?.problem).toBe(
      "A small hair studio takes every booking by phone. Calls interrupt appointments, messages get missed, and the diary only lives at the front desk.",
    );
    expect(booking.overview?.built).toBe(
      "An online booking system. Customers choose a service, a stylist and a free time, and get a confirmation they can use to change or cancel. Staff work from a day calendar, and the owner sets services, prices, staff hours and opening hours, which change the free times straight away.",
    );
    expect(booking.overview?.features).toEqual([
      "Booking in four steps that only offers times that really are free",
      "“Anyone available”, which books the stylist with the most room that day",
      "A database rule that makes double bookings impossible, even when two people book at once",
      "A staff calendar for the day, with moving, cancelling and marking done or no-show",
      "Settings for services, prices, staff, working hours, days off and closures",
      "Confirmation, change and cancellation emails with a calendar file, shown in the demo instead of sent",
      "A private copy of the data for each visitor, reset after 24 hours",
    ]);
    expect(booking.overview?.tech).toEqual([
      "Next.js",
      "React",
      "TypeScript",
      "PostgreSQL",
      "Drizzle ORM",
      "Tailwind CSS",
      "Vitest",
      "Playwright",
    ]);
  });

  it("gives the invoice converter its screenshot and write-up", () => {
    const invoices = PROJECTS.find((p) => p.slug === "invoices")!;
    expect(invoices.screenshot).toBe("/media/invoices/results.png");
    expect(existsSync(join("public", invoices.screenshot!))).toBe(true);
    expect(invoices.overview?.problem).toBe(
      "A small shop gets PDF invoices from the same few suppliers every week, and someone retypes each one into a spreadsheet. It's slow, dull and easy to get wrong.",
    );
    expect(invoices.overview?.built).toBe(
      "A converter that reads each supplier's invoice layout with fixed rules, checks that every invoice's lines and totals add up, and builds one formatted Excel file. Invoices from other suppliers still give up their number, date and total.",
    );
    expect(invoices.overview?.features).toEqual([
      "Reads three suppliers' invoice layouts in full, including invoices that run onto a second page",
      "Checks each invoice's lines, tax and fees against its printed total, and flags the ones that don't add up",
      "Reads US and European number and date formats",
      "Pulls the number, date and total from other suppliers' invoices, and says plainly what it couldn't read",
      "One Excel file with an invoices sheet, a line-items sheet and live totals by currency",
      "Uploads are read in memory and never stored",
    ]);
    expect(invoices.overview?.tech).toEqual([
      "Python",
      "FastAPI",
      "pdfplumber",
      "XlsxWriter",
      "Next.js",
      "TypeScript",
      "pytest",
      "Playwright",
    ]);
  });
});

describe("the smaller tools that are live", () => {
  it("gives the landing page its screenshot and write-up", () => {
    const landing = PROJECTS.find((p) => p.slug === "landing")!;
    expect(landing.summary).toBe("A product launch page with a live forecast and a waitlist form.");
    expect(landing.tech).toEqual(["Next.js", "SVG", "PostgreSQL"]);
    expect(landing.actionLabel).toBe("View the page");
    expect(landing.codePath).toBe("frontend/features/landing");
    expect(existsSync(join("..", landing.codePath))).toBe(true);
    expect(landing.screenshot).toBe("/media/landing/hero.png");
    expect(existsSync(join("public", landing.screenshot!))).toBe(true);
    expect(landing.overview?.problem).toBe(
      "A small company is about to launch its first product and needs one page that explains it quickly and gathers a waitlist. A template looks like every other launch, and a fussy form loses people at the last step.",
    );
    expect(landing.overview?.built).toBe(
      "A launch page for Leavenly, a fictional jar lid that tells home bakers when their sourdough starter peaks. The hero is a live forecast drawn in SVG, and the waitlist form is checked in the browser and again on the server before a sign-up is saved.",
    );
    expect(landing.overview?.features).toEqual([
      "A live forecast drawn in SVG: change the kitchen temperature or the feed, and the jar, the curve and the timing follow",
      "One short animation as the page loads, and none for visitors who ask for reduced motion",
      "A form that checks each field as you leave it, says how to fix each mistake and keeps what you typed",
      "The same checks again on the server, an hourly limit per network and a hidden field that catches bots",
      "Never stores the email address itself, never says whether one is already on the list, and deletes sign-ups every night",
      "The form still works without JavaScript, and the page fits a small phone without sideways scrolling",
    ]);
    expect(landing.overview?.tech).toEqual([
      "Next.js",
      "React",
      "TypeScript",
      "Tailwind CSS",
      "SVG",
      "PostgreSQL",
      "Drizzle ORM",
      "Zod",
      "Vitest",
      "Playwright",
    ]);
  });

  it("gives the task board its screenshot and write-up", () => {
    const tasks = PROJECTS.find((p) => p.slug === "tasks")!;
    expect(tasks.summary).toBe("A drag-and-drop team board that saves in your browser.");
    expect(tasks.tech).toEqual(["React", "dnd kit"]);
    expect(tasks.actionLabel).toBe("Open the board");
    expect(tasks.codePath).toBe("frontend/features/tasks");
    expect(existsSync(join("..", tasks.codePath))).toBe(true);
    expect(tasks.screenshot).toBe("/media/tasks/board.png");
    expect(existsSync(join("public", tasks.screenshot!))).toBe(true);
    expect(tasks.overview?.problem).toBe(
      "A small team keeps its jobs on sticky notes and in a group chat. Things slip, nobody's sure who has what, and last week's plan is lost somewhere up the chat.",
    );
    expect(tasks.overview?.built).toBe(
      "A team board for Dotwell, the online shop from the dashboard demo. Cards and columns move with a mouse, a finger or the keyboard, and cards can be edited, filtered and deleted with undo. The board saves in the browser, so it's still there tomorrow.",
    );
    expect(tasks.overview?.features).toEqual([
      "Drag cards and columns with a mouse or a finger; on a phone, a short press starts the drag so the page still scrolls",
      "Every move works from the keyboard too, and screen readers hear each step in plain words",
      "Cards with a title, notes, label, person and due date, edited in one dialog that can also move them",
      "Search plus label, person and due-date filters, with dragging still working while filtered",
      "Undo after deleting a card or a column, and a reset back to the sample board",
      "Saves after every change, keeps other open tabs in step, and falls back to the sample board if the saved one can't be read",
    ]);
    expect(tasks.overview?.tech).toEqual([
      "React",
      "TypeScript",
      "dnd kit",
      "Zod",
      "Next.js",
      "Tailwind CSS",
      "Vitest",
      "Playwright",
    ]);
  });
});

describe("the Chrome extension", () => {
  it("describes Table Export, with the panel as its cover picture", () => {
    const extension = PROJECTS.find((p) => p.slug === "chrome-extension")!;
    expect(extension.status).toBe("live");
    expect(extension.screenshot).toBe("/media/chrome-extension/panel.png");
    expect(extension.screenshotAddress).toBe("/chrome-extension/sample");
    expect(existsSync(join("public", extension.screenshot!))).toBe(true);
    expect(extension.title).toBe("Chrome extension");
    expect(extension.summary).toBe("Copies any table on a web page into Excel or Google Sheets.");
    expect(extension.tech).toEqual(["JavaScript", "Chrome APIs"]);
    expect(extension.actionLabel).toBe("Watch the demo");
    expect(extension.demoHref).toBe("/chrome-extension#video");
    expect(extension.codePath).toBe("extensions/chrome");
    expect(existsSync(join("..", extension.codePath))).toBe(true);
    expect(extension.overview?.problem).toBe(
      "Price lists, stock reports and league tables live on web pages, and copying one into a spreadsheet by hand loses merged cells, turns prices into text and takes ages.",
    );
    expect(extension.overview?.built).toBe(
      "A Chrome extension that finds every table on the page you're looking at and turns the one you choose into an Excel file, a CSV file or text that pastes straight into Google Sheets. It reads the page only when you press its button, asks for no other access, and sends nothing anywhere.",
    );
    expect(extension.overview?.features).toEqual([
      "Lists every table on the page by its caption or nearest heading, with its size",
      "Hover a table in the list to find it on the page, or pick it on the page itself",
      "Merged cells are filled in, so every row stands on its own in a spreadsheet",
      "Prices and percentages arrive in Excel as numbers in the right format, while codes like 007 stay as text",
      "Excel files get a bold, frozen header row and a filter; CSV files open cleanly in Excel",
      "Asks Chrome for the least access an extension can have: only the tab you use it on, only when you press its button",
    ]);
    expect(extension.overview?.tech).toEqual([
      "JavaScript",
      "Chrome extensions (Manifest V3)",
      "Chrome scripting API",
      "Shadow DOM",
      "Office Open XML",
      "Vitest",
      "Playwright",
    ]);
  });
});

describe("the WordPress plugin", () => {
  it("describes Opening Hours, with the bakery's page as its cover picture, and points at its demo site and its folder", () => {
    const plugin = PROJECTS.find((p) => p.slug === "wordpress-plugin")!;
    expect(plugin.status).toBe("live");
    expect(plugin.screenshot).toBe("/media/wordpress-plugin/page.png");
    // The cover is the demo site's page, at its address there.
    expect(plugin.screenshotAddress).toBe("/visit-us/");
    expect(existsSync(join("public", plugin.screenshot!))).toBe(true);
    expect(plugin.title).toBe("WordPress plugin");
    expect(plugin.summary).toBe("Shows a shop's opening hours and whether it's open right now.");
    expect(plugin.tech).toEqual(["PHP", "WordPress"]);
    expect(plugin.actionLabel).toBe("Open in WordPress");
    expect(plugin.demoHref).toBe("/wordpress-plugin#try");
    expect(plugin.codePath).toBe("wordpress/sw-opening-hours");
    expect(existsSync(join("..", plugin.codePath, "sw-opening-hours.php"))).toBe(true);
    expect(plugin.overview?.problem).toBe(
      "A shop's hours change for holidays, stocktakes and short days, and a website that still says it's open when the door is locked costs a wasted trip and a bad review.",
    );
    expect(plugin.overview?.built).toBe(
      "A WordPress plugin that lets a shop set its weekly hours and special days in the dashboard, shows them on any page as a block or a shortcode, and tells visitors whether it's open right now, even on a cached page. It also gives Google the hours in the format search results read.",
    );
    expect(plugin.overview?.features).toEqual([
      "A week of opening times with a lunch break and late nights past midnight",
      "Special days for holidays and closures, shown to visitors a month ahead",
      "An 'Open now' badge that checks the time again in the visitor's browser",
      "Blocks for the block editor and shortcodes for older themes",
      "Opening hours for Google as structured data, special days included",
      "Checks every value before saving, names each mistake, and removes its data when uninstalled",
    ]);
    expect(plugin.overview?.tech).toEqual([
      "PHP",
      "WordPress",
      "Gutenberg blocks",
      "REST API",
      "Schema.org",
      "WordPress Playground",
      "Vitest",
      "Playwright",
    ]);
  });
});

describe("codeUrl", () => {
  it("keeps the form to Google Sheets hidden until the owner connects a sheet and a chat", () => {
    const forms = PROJECTS.find((p) => p.slug === "forms")!;
    expect(forms.status).toBe("hidden");
    expect(forms.summary).toBe("A website form that adds a row to a sheet and sends an alert.");
    expect(forms.tech).toEqual(["Google Sheets", "Webhooks"]);
    expect(forms.actionLabel).toBe("Send a test entry");
    expect(forms.demoHref).toBe("/forms/demo");
    expect(forms.codePath).toBe("frontend/features/forms");
    expect(existsSync(join("..", forms.codePath))).toBe(true);
    expect(forms.overview?.problem).toBe(
      "Returns reach a small shop by email, each written differently: no order number, no reason, no word on what the customer wants. Someone retypes every one into a spreadsheet and tells the team.",
    );
    expect(forms.overview?.built).toBe(
      "A returns form for Dotwell, the online shop from the dashboard demo. Each request is checked, added to a Google Sheet as a new row through Google's Sheets API, and announced in the team's chat through a webhook. The customer sees their own row and whether the message went.",
    );
    expect(forms.overview?.features).toEqual([
      "Every answer is a fixed choice or a checked order number, so the sheet stays tidy and nobody can send free text",
      "Checks each field as it's left and again on the server, and still works with JavaScript turned off",
      "Signs in to Google with a service account and no Google library: a signed token, renewed before it runs out",
      "Writes rows as plain text, never as formulas, and puts the header back if someone changes it",
      "Shows each person their own row and its number, while everyone else's rows stay hidden",
      "A chat alert that can't ping anyone; if the chat is down, the row is still saved and the page says so",
    ]);
    expect(forms.overview?.tech).toEqual([
      "Next.js",
      "React",
      "TypeScript",
      "Google Sheets API",
      "Discord webhooks",
      "Zod",
      "PostgreSQL",
      "Vitest",
      "Playwright",
    ]);
  });

  it("points at the project's folder in the public repo", () => {
    const dashboard = PROJECTS.find((p) => p.slug === "dashboard")!;
    expect(codeUrl(dashboard)).toBe("https://github.com/sabeehwasim/portfolio/tree/main/frontend/features/dashboard");
    expect(SITE.repoUrl).toBe("https://github.com/sabeehwasim/portfolio");
  });
});
