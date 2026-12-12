import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { type Project, codeUrl } from "@/lib/projects";
import { SITE } from "@/lib/site";
import { NotPublicTag } from "./NotPublicTag";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
      <div className="mt-2 leading-relaxed text-ink/85">{children}</div>
    </section>
  );
}

/** The `/<slug>` page: what the project is, why it exists, and a way into the demo. */
export function ProjectOverview({
  project,
  action,
  video,
  children,
}: {
  project: Project;
  /** Replaces the link to the demo, for a project that has to set something up first, such as a visitor's copy. */
  action?: ReactNode;
  /**
   * A silent recording of the demo, shown after the screenshot: WebM, and the same as MP4 for Safari before iOS
   * 17.4, which can't play WebM. Its poster defaults to the screenshot.
   */
  video?: { webm: string; mp4: string; poster?: string };
  /** The project's own sections, such as how to install it: after the video and before the write-up. */
  children?: ReactNode;
}) {
  const { overview } = project;

  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <div className="max-w-[72ch]">
          <h1 className="text-[2rem] font-extrabold leading-tight tracking-tight sm:text-[2.4rem]">
            {project.title}
            <NotPublicTag project={project} />
          </h1>
          <p className="mt-2 text-lg text-ink/85">{project.summary}</p>
          <p className="mt-1 text-sm text-muted">{SITE.demoNote}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            {action ?? (
              <Link href={project.demoHref} className="rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white">
                {project.actionLabel}
              </Link>
            )}
            <a
              href={codeUrl(project)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium underline underline-offset-4"
            >
              View code
            </a>
          </div>
        </div>

        {project.screenshot && (
          <div className="mt-10 max-w-4xl overflow-hidden rounded-lg bg-surface shadow-[0_10px_30px_rgba(24,33,43,0.14)]">
            <span aria-hidden className="flex h-7 items-center gap-1 bg-tint px-3 text-[11px] text-muted">
              <span className="size-2 rounded-full bg-[#c3ccd6]" />
              <span className="size-2 rounded-full bg-[#c3ccd6]" />
              <span className="size-2 rounded-full bg-[#c3ccd6]" />
              <span className="ml-2">{project.screenshotAddress ?? project.demoHref}</span>
            </span>
            <Image
              src={project.screenshot}
              alt={`Screenshot of ${project.title}`}
              width={1280}
              height={800}
              sizes="(min-width: 1024px) 896px, 100vw"
              className="block h-auto w-full"
              preload
            />
          </div>
        )}

        {video && (
          <div
            id="video"
            className="mt-6 max-w-4xl scroll-mt-6 overflow-hidden rounded-lg bg-surface shadow-[0_10px_30px_rgba(24,33,43,0.14)]"
          >
            <video
              controls
              preload="none"
              poster={video.poster ?? project.screenshot}
              width={1280}
              height={800}
              aria-label={`Video of ${project.title}`}
              className="block h-auto w-full"
            >
              <source src={video.webm} type="video/webm" />
              <source src={video.mp4} type="video/mp4" />
            </video>
          </div>
        )}

        {children}

        {overview && (
          <div className="max-w-[72ch]">
            <Part title="The problem">
              <p>{overview.problem}</p>
            </Part>
            <Part title="What I built">
              <p>{overview.built}</p>
            </Part>
            <Part title="Key features">
              <ul className="list-disc space-y-1 pl-5">
                {overview.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </Part>
            <Part title="Tech used">
              <p>{(overview.tech ?? project.tech).join(", ")}</p>
            </Part>
          </div>
        )}
      </div>
    </main>
  );
}
