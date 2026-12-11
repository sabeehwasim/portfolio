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
  /** Write-up for the overview page, added in the project's milestone. */
  overview?: { problem: string; built: string; features: string[] };
};

export const PROJECTS: Project[] = [
  {
    slug: "dashboard",
    title: "Orders & inventory dashboard",
    group: "main",
    status: "hidden",
    summary: "One screen for sales, orders and stock.",
    tech: ["Next.js", "PostgreSQL", "Charts"],
    actionLabel: "Open the dashboard",
    demoHref: "/dashboard/demo",
    problem: "Our orders and stock live in five different spreadsheets.",
    codePath: "frontend/app/dashboard",
  },
  {
    slug: "invoices",
    title: "Invoices to Excel",
    group: "main",
    status: "hidden",
    summary: "Upload the PDFs, download one spreadsheet.",
    tech: ["Python", "PDF parsing", "Excel"],
    actionLabel: "Try the converter",
    demoHref: "/invoices/demo",
    problem: "We retype supplier invoices into Excel every week.",
    codePath: "backend/app/invoices",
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
    status: "hidden",
    summary: "A fast, polished page for a fictional product launch.",
    tech: ["Next.js"],
    actionLabel: "View the page",
    demoHref: "/landing/demo",
    codePath: "frontend/app/landing",
  },
  {
    slug: "tasks",
    title: "Task board",
    group: "small",
    status: "hidden",
    summary: "Drag-and-drop board for planning work.",
    tech: ["React"],
    actionLabel: "Try it",
    demoHref: "/tasks/demo",
    codePath: "frontend/app/tasks",
  },
  {
    slug: "forms",
    title: "Form to Google Sheets",
    group: "small",
    status: "hidden",
    summary: "A website form that adds a row to a sheet and sends an alert.",
    tech: ["APIs"],
    actionLabel: "Send a test entry",
    demoHref: "/forms/demo",
    codePath: "frontend/app/forms",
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
