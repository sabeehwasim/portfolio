import type { Project } from "@/lib/projects";

export function makeProject(overrides: Partial<Project> & Pick<Project, "slug">): Project {
  return {
    title: `Title of ${overrides.slug}`,
    group: "small",
    status: "live",
    summary: `Summary of ${overrides.slug}.`,
    tech: ["Next.js"],
    actionLabel: "Try it",
    demoHref: `/${overrides.slug}/demo`,
    codePath: `frontend/app/${overrides.slug}`,
    ...overrides,
  };
}

export const fixtureProjects: Project[] = [
  makeProject({ slug: "main-live", group: "main", status: "live", problem: "Live problem." }),
  makeProject({ slug: "main-hidden", group: "main", status: "hidden", problem: "Hidden problem." }),
  makeProject({ slug: "small-live", group: "small", status: "live" }),
  makeProject({ slug: "small-hidden", group: "small", status: "hidden" }),
];
