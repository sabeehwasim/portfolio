import type { DeploymentEnv } from "./env";
import { SITE } from "./site";

export type ProjectGroup = "main" | "small";
export type ProjectStatus = "live" | "hidden";

export type Project = {
  slug: string;
  title: string;
  group: ProjectGroup;
  /** `hidden` projects only appear on previews and in development. */
  status: ProjectStatus;
  summary: string;
  tech: string[];
  actionLabel: string;
  demoHref: string;
  /** Main projects only: the problem, in a business owner's words. */
  problem?: string;
  /** Public path of the project's main screenshot, e.g. `/media/dashboard/hero.png`. */
  screenshot?: string;
  /**
   * The address in the screenshot's window bar when the screenshot is of another page than `demoHref`, such as a
   * sample page the project runs on.
   */
  screenshotAddress?: string;
  /** Folder in the repository that holds the project's code. */
  codePath: string;
  /**
   * Write-up for the overview page, added in the project's milestone. `tech` is the full list the page shows
   * under "Tech used"; without it the page shows the short `tech` list from the home page's card.
   */
  overview?: { problem: string; built: string; features: string[]; tech?: string[] };
};

export const PROJECTS: Project[] = [
  {
    slug: "dashboard",
    title: "Orders & inventory dashboard",
    group: "main",
    status: "live",
    summary: "One screen for sales, orders and stock.",
    tech: ["Next.js", "PostgreSQL", "Charts"],
    actionLabel: "Open the dashboard",
    demoHref: "/dashboard/demo",
    problem: "Our orders and stock live in five different spreadsheets.",
    screenshot: "/media/dashboard/today.png",
    codePath: "frontend/features/dashboard",
    overview: {
      problem:
        "A small online shop keeps orders in one spreadsheet, stock in another and sales in a third. Nobody can see at a glance what needs packing or what's about to sell out.",
      built:
        "A dashboard that opens on the day's work: orders to pack, products running low and sales this week. Orders and stock live in one database, with search, filters, bulk updates and spreadsheet import and export.",
      features: [
        "A Today view that puts overdue orders and products about to sell out first",
        "Orders you can search, filter and update one at a time or in bulk",
        "Low-stock warnings with days of stock left, and quick restocking",
        "Spreadsheet import that previews every change before it's applied, plus CSV export",
        "Reports comparing revenue, orders and average order value with the previous period",
        "A private copy of the data for each visitor, reset after 24 hours",
      ],
      tech: ["Next.js", "React", "TypeScript", "PostgreSQL", "Drizzle ORM", "Tailwind CSS", "Vitest", "Playwright"],
    },
  },
  {
    slug: "invoices",
    title: "Invoices to Excel",
    group: "main",
    status: "live",
    summary: "Upload the PDFs, download one spreadsheet.",
    tech: ["Python", "PDF parsing", "Excel"],
    actionLabel: "Try the converter",
    demoHref: "/invoices/demo",
    problem: "We retype supplier invoices into Excel every week.",
    screenshot: "/media/invoices/results.png",
    codePath: "backend/app/invoices",
    overview: {
      problem:
        "A small shop gets PDF invoices from the same few suppliers every week, and someone retypes each one into a spreadsheet. It's slow, dull and easy to get wrong.",
      built:
        "A converter that reads each supplier's invoice layout with fixed rules, checks that every invoice's lines and totals add up, and builds one formatted Excel file. Invoices from other suppliers still give up their number, date and total.",
      features: [
        "Reads three suppliers' invoice layouts in full, including invoices that run onto a second page",
        "Checks each invoice's lines, tax and fees against its printed total, and flags the ones that don't add up",
        "Reads US and European number and date formats",
        "Pulls the number, date and total from other suppliers' invoices, and says plainly what it couldn't read",
        "One Excel file with an invoices sheet, a line-items sheet and live totals by currency",
        "Uploads are read in memory and never stored",
      ],
      tech: ["Python", "FastAPI", "pdfplumber", "XlsxWriter", "Next.js", "TypeScript", "pytest", "Playwright"],
    },
  },
  {
    slug: "booking",
    title: "Booking system",
    group: "main",
    status: "live",
    summary: "Customers pick a time, staff see their day.",
    tech: ["Next.js", "PostgreSQL"],
    actionLabel: "Book a test appointment",
    demoHref: "/booking/demo",
    problem: "Customers phone us to book because we can't take bookings online.",
    screenshot: "/media/booking/calendar.png",
    screenshotAddress: "/booking/demo/calendar",
    codePath: "frontend/features/booking",
    overview: {
      problem:
        "A small hair studio takes every booking by phone. Calls interrupt appointments, messages get missed, and the diary only lives at the front desk.",
      built:
        "An online booking system. Customers choose a service, a stylist and a free time, and get a confirmation they can use to change or cancel. Staff work from a day calendar, and the owner sets services, prices, staff hours and opening hours, which change the free times straight away.",
      features: [
        "Booking in four steps that only offers times that really are free",
        "“Anyone available”, which books the stylist with the most room that day",
        "A database rule that makes double bookings impossible, even when two people book at once",
        "A staff calendar for the day, with moving, cancelling and marking done or no-show",
        "Settings for services, prices, staff, working hours, days off and closures",
        "Confirmation, change and cancellation emails with a calendar file, shown in the demo instead of sent",
        "A private copy of the data for each visitor, reset after 24 hours",
      ],
      tech: ["Next.js", "React", "TypeScript", "PostgreSQL", "Drizzle ORM", "Tailwind CSS", "Vitest", "Playwright"],
    },
  },
  {
    slug: "scraper",
    title: "Web scraper",
    group: "small",
    status: "live",
    summary: "Collects a practice bookshop's prices and stock into Excel.",
    tech: ["Python", "FastAPI"],
    actionLabel: "Run it",
    demoHref: "/scraper/demo",
    screenshot: "/media/scraper/done.png",
    codePath: "backend/app/scraper",
    overview: {
      problem:
        "A shop owner copies a competitor's prices and stock into a spreadsheet by hand every week. It eats an afternoon, and one slip puts a wrong price in the sheet.",
      built:
        "A scraper for Books to Scrape, a practice bookshop made for learning web scraping. Pick a category and how many pages, watch each request and each book come in, then download the results as an Excel or CSV file. The same Python code runs from the command line.",
      features: [
        "Shows each request and each book as it arrives, with a progress bar and a Stop button that keeps what's been collected",
        "Opens each book's own page for its stock count and product code, four at a time, and keeps the shop's order",
        "Clean values: prices and ratings as numbers, availability as yes or no, and titles as working links",
        "Excel with a frozen, filterable header, prices in pounds and a sheet that records the run, or CSV that opens cleanly in Excel",
        "Polite to the shop: four requests at a time, one retry when a page fails, and pages kept for an hour so a rerun doesn't ask again",
        "Uses a saved copy when the shop doesn't answer and says so, and stops safely at 5 pages, 100 books or 40 seconds",
      ],
      tech: [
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
      ],
    },
  },
  {
    slug: "landing",
    title: "Landing page",
    group: "small",
    status: "live",
    summary: "A product launch page with a live forecast and a waitlist form.",
    tech: ["Next.js", "SVG", "PostgreSQL"],
    actionLabel: "View the page",
    demoHref: "/landing/demo",
    screenshot: "/media/landing/hero.png",
    codePath: "frontend/features/landing",
    overview: {
      problem:
        "A small company is about to launch its first product and needs one page that explains it quickly and gathers a waitlist. A template looks like every other launch, and a fussy form loses people at the last step.",
      built:
        "A launch page for Leavenly, a fictional jar lid that tells home bakers when their sourdough starter peaks. The hero is a live forecast drawn in SVG, and the waitlist form is checked in the browser and again on the server before a sign-up is saved.",
      features: [
        "A live forecast drawn in SVG: change the kitchen temperature or the feed, and the jar, the curve and the timing follow",
        "One short animation as the page loads, and none for visitors who ask for reduced motion",
        "A form that checks each field as you leave it, says how to fix each mistake and keeps what you typed",
        "The same checks again on the server, an hourly limit per network and a hidden field that catches bots",
        "Never stores the email address itself, never says whether one is already on the list, and deletes sign-ups every night",
        "The form still works without JavaScript, and the page fits a small phone without sideways scrolling",
      ],
      tech: [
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
      ],
    },
  },
  {
    slug: "tasks",
    title: "Task board",
    group: "small",
    status: "live",
    summary: "A drag-and-drop team board that saves in your browser.",
    tech: ["React", "dnd kit"],
    actionLabel: "Open the board",
    demoHref: "/tasks/demo",
    screenshot: "/media/tasks/board.png",
    codePath: "frontend/features/tasks",
    overview: {
      problem:
        "A small team keeps its jobs on sticky notes and in a group chat. Things slip, nobody's sure who has what, and last week's plan is lost somewhere up the chat.",
      built:
        "A team board for Dotwell, the online shop from the dashboard demo. Cards and columns move with a mouse, a finger or the keyboard, and cards can be edited, filtered and deleted with undo. The board saves in the browser, so it's still there tomorrow.",
      features: [
        "Drag cards and columns with a mouse or a finger; on a phone, a short press starts the drag so the page still scrolls",
        "Every move works from the keyboard too, and screen readers hear each step in plain words",
        "Cards with a title, notes, label, person and due date, edited in one dialog that can also move them",
        "Search plus label, person and due-date filters, with dragging still working while filtered",
        "Undo after deleting a card or a column, and a reset back to the sample board",
        "Saves after every change, keeps other open tabs in step, and falls back to the sample board if the saved one can't be read",
      ],
      tech: ["React", "TypeScript", "dnd kit", "Zod", "Next.js", "Tailwind CSS", "Vitest", "Playwright"],
    },
  },
  {
    slug: "forms",
    title: "Form to Google Sheets",
    group: "small",
    status: "hidden",
    summary: "A website form that adds a row to a sheet and sends an alert.",
    tech: ["Google Sheets", "Webhooks"],
    actionLabel: "Send a test entry",
    demoHref: "/forms/demo",
    codePath: "frontend/features/forms",
    overview: {
      problem:
        "Returns reach a small shop by email, each written differently: no order number, no reason, no word on what the customer wants. Someone retypes every one into a spreadsheet and tells the team.",
      built:
        "A returns form for Dotwell, the online shop from the dashboard demo. Each request is checked, added to a Google Sheet as a new row through Google's Sheets API, and announced in the team's chat through a webhook. The customer sees their own row and whether the message went.",
      features: [
        "Every answer is a fixed choice or a checked order number, so the sheet stays tidy and nobody can send free text",
        "Checks each field as it's left and again on the server, and still works with JavaScript turned off",
        "Signs in to Google with a service account and no Google library: a signed token, renewed before it runs out",
        "Writes rows as plain text, never as formulas, and puts the header back if someone changes it",
        "Shows each person their own row and its number, while everyone else's rows stay hidden",
        "A chat alert that can't ping anyone; if the chat is down, the row is still saved and the page says so",
      ],
      tech: [
        "Next.js",
        "React",
        "TypeScript",
        "Google Sheets API",
        "Discord webhooks",
        "Zod",
        "PostgreSQL",
        "Vitest",
        "Playwright",
      ],
    },
  },
  {
    slug: "chrome-extension",
    title: "Chrome extension",
    group: "small",
    status: "live",
    summary: "Copies any table on a web page into Excel or Google Sheets.",
    tech: ["JavaScript", "Chrome APIs"],
    actionLabel: "Watch the demo",
    demoHref: "/chrome-extension#video",
    screenshot: "/media/chrome-extension/panel.png",
    screenshotAddress: "/chrome-extension/sample",
    codePath: "extensions/chrome",
    overview: {
      problem:
        "Price lists, stock reports and league tables live on web pages, and copying one into a spreadsheet by hand loses merged cells, turns prices into text and takes ages.",
      built:
        "A Chrome extension that finds every table on the page you're looking at and turns the one you choose into an Excel file, a CSV file or text that pastes straight into Google Sheets. It reads the page only when you press its button, asks for no other access, and sends nothing anywhere.",
      features: [
        "Lists every table on the page by its caption or nearest heading, with its size",
        "Hover a table in the list to find it on the page, or pick it on the page itself",
        "Merged cells are filled in, so every row stands on its own in a spreadsheet",
        "Prices and percentages arrive in Excel as numbers in the right format, while codes like 007 stay as text",
        "Excel files get a bold, frozen header row and a filter; CSV files open cleanly in Excel",
        "Asks Chrome for the least access an extension can have: only the tab you use it on, only when you press its button",
      ],
      tech: [
        "JavaScript",
        "Chrome extensions (Manifest V3)",
        "Chrome scripting API",
        "Shadow DOM",
        "Office Open XML",
        "Vitest",
        "Playwright",
      ],
    },
  },
  {
    slug: "wordpress-plugin",
    title: "WordPress plugin",
    group: "small",
    status: "live",
    summary: "Shows a shop's opening hours and whether it's open right now.",
    tech: ["PHP", "WordPress"],
    actionLabel: "Open in WordPress",
    demoHref: "/wordpress-plugin#try",
    screenshot: "/media/wordpress-plugin/page.png",
    screenshotAddress: "/visit-us/",
    codePath: "wordpress/sw-opening-hours",
    overview: {
      problem:
        "A shop's hours change for holidays, stocktakes and short days, and a website that still says it's open when the door is locked costs a wasted trip and a bad review.",
      built:
        "A WordPress plugin that lets a shop set its weekly hours and special days in the dashboard, shows them on any page as a block or a shortcode, and tells visitors whether it's open right now, even on a cached page. It also gives Google the hours in the format search results read.",
      features: [
        "A week of opening times with a lunch break and late nights past midnight",
        "Special days for holidays and closures, shown to visitors a month ahead",
        "An 'Open now' badge that checks the time again in the visitor's browser",
        "Blocks for the block editor and shortcodes for older themes",
        "Opening hours for Google as structured data, special days included",
        "Checks every value before saving, names each mistake, and removes its data when uninstalled",
      ],
      tech: [
        "PHP",
        "WordPress",
        "Gutenberg blocks",
        "REST API",
        "Schema.org",
        "WordPress Playground",
        "Vitest",
        "Playwright",
      ],
    },
  },
];

export function visibleProjects(env: DeploymentEnv, list: Project[] = PROJECTS): Project[] {
  return env === "production" ? list.filter((p) => p.status === "live") : list;
}

export function projectsInGroup(group: ProjectGroup, env: DeploymentEnv, list: Project[] = PROJECTS): Project[] {
  return visibleProjects(env, list).filter((p) => p.group === group);
}

export function findProject(slug: string, env: DeploymentEnv, list: Project[] = PROJECTS): Project | undefined {
  return visibleProjects(env, list).find((p) => p.slug === slug);
}

export function codeUrl(project: Project): string {
  return `${SITE.repoUrl}/tree/main/${project.codePath}`;
}
