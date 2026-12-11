import type { DeploymentEnv } from "@/lib/env";
import { type Project, projectsInGroup } from "@/lib/projects";
import { Hero } from "./Hero";
import { HowIWork } from "./HowIWork";
import { ProblemsSection } from "./ProblemsSection";
import { SmallerTools } from "./SmallerTools";

export function HomeContent({ env, projects }: { env: DeploymentEnv; projects: Project[] }) {
  const main = projectsInGroup("main", env, projects);
  const small = projectsInGroup("small", env, projects);

  return (
    <main className="flex-1">
      <Hero mainProjects={main} hasProjects={main.length + small.length > 0} />
      <ProblemsSection projects={main} id="projects" />
      <SmallerTools projects={small} id={main.length > 0 ? undefined : "projects"} />
      <HowIWork />
    </main>
  );
}
