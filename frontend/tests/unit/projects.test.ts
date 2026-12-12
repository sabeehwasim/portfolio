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

  it("makes the dashboard and the invoice converter live and keeps the rest hidden until their milestones ship", () => {
    expect(PROJECTS.filter((p) => p.status === "live").map((p) => p.slug)).toEqual(["dashboard", "invoices"]);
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

describe("codeUrl", () => {
  it("points at the project's folder in the public repo", () => {
    const dashboard = PROJECTS.find((p) => p.slug === "dashboard")!;
    expect(codeUrl(dashboard)).toBe("https://github.com/sabeehwasim/portfolio/tree/main/frontend/features/dashboard");
    expect(SITE.repoUrl).toBe("https://github.com/sabeehwasim/portfolio");
  });
});
