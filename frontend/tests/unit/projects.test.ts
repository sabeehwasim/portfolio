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

  it("keeps every project hidden until its milestone ships", () => {
    for (const p of PROJECTS) expect(p.status).toBe("hidden");
  });
});

describe("codeUrl", () => {
  it("points at the project's folder in the public repo", () => {
    const dashboard = PROJECTS.find((p) => p.slug === "dashboard")!;
    expect(codeUrl(dashboard)).toBe("https://github.com/sabeehwasim/portfolio/tree/main/frontend/app/dashboard");
    expect(SITE.repoUrl).toBe("https://github.com/sabeehwasim/portfolio");
  });
});
