import Link from "next/link";
import { NotPublicTag } from "@/components/project/NotPublicTag";
import type { Project } from "@/lib/projects";

export function SmallerTools({ projects, id }: { projects: Project[]; id?: string }) {
  if (projects.length === 0) return null;

  return (
    <section id={id} className="scroll-mt-6">
      <div className="mx-auto w-full max-w-6xl px-5 pt-12 sm:px-8 sm:pt-16">
        <h2 className="text-2xl font-extrabold tracking-tight">Smaller tools</h2>
        <p className="mt-1 text-sm text-muted">Quick projects that match common one-off jobs.</p>
        <ul className="mt-6 rounded-xl bg-surface p-2">
          {projects.map((project) => (
            <li
              key={project.slug}
              className="grid gap-1.5 rounded-md px-4 py-3 odd:bg-tint md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_110px_170px] md:items-center md:gap-5"
            >
              <h3 className="text-[17px] font-extrabold tracking-tight">
                <Link href={`/${project.slug}`} className="underline-offset-4 hover:underline">
                  {project.title}
                </Link>
                <NotPublicTag project={project} />
              </h3>
              <p className="text-sm text-ink/80">{project.summary}</p>
              <p className="text-xs text-muted">{project.tech.join(", ")}</p>
              <Link
                href={project.demoHref}
                className="mt-1 justify-self-start rounded-md border-[1.5px] border-action px-3 py-1 text-sm font-bold text-action md:mt-0 md:justify-self-end"
              >
                {project.actionLabel}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
