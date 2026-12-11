import type { Project } from "@/lib/projects";
import { SITE } from "@/lib/site";
import { HeroWindows } from "./HeroWindows";

export function Hero({ mainProjects, hasProjects }: { mainProjects: Project[]; hasProjects: boolean }) {
  const hasWindows = mainProjects.some((p) => p.screenshot);

  return (
    <section className="mx-auto w-full max-w-6xl px-5 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-14">
      <div className={hasWindows ? "grid items-center gap-10 lg:grid-cols-[5fr_7fr]" : "max-w-2xl"}>
        <div>
          <h1 className="text-[2rem] font-extrabold leading-[1.08] tracking-tight sm:text-[2.6rem]">
            I build web apps, dashboards and automation tools for small businesses.
          </h1>
          <p className="mt-4 max-w-[36ch] text-base leading-relaxed text-ink/80">
            Every project on this page is a working demo. Open one and try it.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            {hasProjects && (
              <a href="#projects" className="rounded-md bg-action px-4 py-2.5 text-sm font-bold text-white">
                Try a demo
              </a>
            )}
            <a
              href={SITE.upworkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium underline underline-offset-4"
            >
              Hire me on Upwork
            </a>
          </div>
          <p className="mt-4 text-xs text-muted">Demos use fictional businesses and sample data.</p>
        </div>
        <HeroWindows projects={mainProjects} />
      </div>
    </section>
  );
}
