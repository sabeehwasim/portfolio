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
    status: "hidden",
    summary: "Customers pick a time, staff see their day.",
    tech: ["Next.js", "PostgreSQL"],
    actionLabel: "Book a test appointment",
    demoHref: "/booking/demo",
    problem: "Customers phone us to book because we can't take bookings online.",
    codePath: "frontend/app/booking",
  },
  {
    slug: "scraper",
    title: "Web scraper",
    group: "small",
    status: "hidden",
    summary: "Collects product data from a website into Excel.",
    tech: ["Python"],
    actionLabel: "Run it",
    demoHref: "/scraper/demo",
    codePath: "backend/app/scraper",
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
  },
  {
    slug: "chrome-extension",
    title: "Chrome extension",
    group: "small",
    status: "hidden",
    summary: "A browser add-on, with a demo video and download.",
    tech: ["JavaScript"],
    actionLabel: "Watch the demo",
    demoHref: "/chrome-extension#video",
    codePath: "extensions/chrome",
  },
  {
    slug: "wordpress-plugin",
    title: "WordPress plugin",
    group: "small",
    status: "hidden",
    summary: "Runs live in a WordPress site inside your browser.",
    tech: ["PHP", "WordPress"],
    actionLabel: "Open in WordPress",
    demoHref: "/wordpress-plugin#try",
    codePath: "wordpress/faq-plugin",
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
