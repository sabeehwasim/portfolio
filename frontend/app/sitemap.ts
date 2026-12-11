import type { MetadataRoute } from "next";
import { type DeploymentEnv, deploymentEnv } from "@/lib/env";
import { type Project, PROJECTS, visibleProjects } from "@/lib/projects";
import { SITE } from "@/lib/site";

// No lastModified: a `new Date()` here would stop the sitemap being prerendered.
export function buildSitemap(env: DeploymentEnv, list: Project[] = PROJECTS): MetadataRoute.Sitemap {
  return [
    { url: `${SITE.url}/` },
    ...visibleProjects(env, list).map((project) => ({ url: `${SITE.url}/${project.slug}` })),
  ];
}

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemap(deploymentEnv());
}
