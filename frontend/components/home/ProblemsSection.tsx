import Image from "next/image";
import Link from "next/link";
import { NotPublicTag } from "@/components/project/NotPublicTag";
import type { Project } from "@/lib/projects";

/** The row's columns on wider screens: the problem, the screenshot and the fix, as far as the project has them. */
function columns(project: Project): string {
  if (project.problem && project.screenshot) return "md:grid-cols-[1.15fr_180px_1fr]";
  if (project.problem) return "md:grid-cols-[1.15fr_1fr]";
  if (project.screenshot) return "md:grid-cols-[180px_1fr]";
  return "";
}

export function ProblemsSection({ projects, id }: { projects: Project[]; id?: string }) {
  if (projects.length === 0) return null;

  return (
    <section id={id} className="scroll-mt-6 bg-surface">
      <div className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <h2 className="text-2xl font-extrabold tracking-tight">Everyday problems, working fixes</h2>
        <p className="mt-1 text-sm text-muted">
          The main projects, each starting from something a business owner might say.
        </p>
        <ul className="mt-6 divide-y divide-tint">
          {projects.map((project) => (
            <li key={project.slug} className={`grid gap-4 py-6 md:items-center md:gap-8 ${columns(project)}`}>
              {project.problem && (
                <p className="text-xl font-bold leading-snug">
                  &ldquo;{project.problem}&rdquo;
                </p>
              )}
              {project.screenshot && (
                <div className="hidden overflow-hidden rounded-lg bg-desk p-1.5 md:block">
                  <Image
                    src={project.screenshot}
                    alt=""
                    width={1280}
                    height={800}
                    sizes="180px"
                    className="block h-auto w-full rounded"
                  />
                </div>
              )}
              <div>
                <h3 className="text-base font-bold">
                  <Link href={`/${project.slug}`} className="underline-offset-4 hover:underline">
                    {project.title}
                  </Link>
                  <NotPublicTag project={project} />
                </h3>
                <p className="mt-0.5 text-sm text-ink/80">{project.summary}</p>
                <Link
                  href={project.demoHref}
                  className="mt-3 inline-block rounded-md bg-action px-3 py-1.5 text-sm font-bold text-white"
                >
                  {project.actionLabel}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
