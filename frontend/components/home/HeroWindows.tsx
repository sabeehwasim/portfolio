import Image from "next/image";
import Link from "next/link";
import type { Project } from "@/lib/projects";

/**
 * Wide screens: up to three overlapping app windows, slightly rotated, like apps open on a desk.
 * Narrow screens: only the first window, flat.
 */
const LAYOUTS: Record<number, { box: string; windows: string[] }> = {
  1: { box: "", windows: ["lg:-rotate-[1.5deg]"] },
  2: {
    box: "lg:h-[320px]",
    windows: [
      "lg:absolute lg:left-0 lg:top-0 lg:z-10 lg:w-[66%] lg:-rotate-[1.5deg]",
      "lg:absolute lg:right-0 lg:top-20 lg:z-20 lg:w-[58%] lg:rotate-[1.5deg]",
    ],
  },
  3: {
    box: "lg:h-[380px]",
    windows: [
      "lg:absolute lg:left-0 lg:top-0 lg:z-10 lg:w-[62%] lg:-rotate-[1.5deg]",
      "lg:absolute lg:right-0 lg:top-14 lg:z-20 lg:w-[54%] lg:rotate-[1.5deg]",
      "lg:absolute lg:bottom-0 lg:left-[18%] lg:z-30 lg:w-[52%] lg:-rotate-[0.5deg]",
    ],
  },
};

export function HeroWindows({ projects }: { projects: Project[] }) {
  const shown = projects.filter((p) => p.screenshot).slice(0, 3);
  if (shown.length === 0) return null;
  const layout = LAYOUTS[shown.length];

  return (
    <div className={`relative ${layout.box}`}>
      {shown.map((project, i) => (
        <Link
          key={project.slug}
          href={project.demoHref}
          className={`${i > 0 ? "hidden lg:block" : "block"} overflow-hidden rounded-lg bg-surface shadow-[0_10px_30px_rgba(24,33,43,0.18)] ${layout.windows[i]}`}
        >
          <span className="flex h-6 items-center gap-1 bg-tint px-2 text-[10px] text-muted">
            <span className="size-1.5 rounded-full bg-[#c3ccd6]" />
            <span className="size-1.5 rounded-full bg-[#c3ccd6]" />
            <span className="size-1.5 rounded-full bg-[#c3ccd6]" />
            <span className="ml-1.5">/{project.slug}</span>
          </span>
          <Image
            src={project.screenshot!}
            alt={`Screenshot of ${project.title}`}
            width={1280}
            height={800}
            sizes="(min-width: 1024px) 40vw, 100vw"
            className="block h-auto w-full"
            priority={i === 0}
          />
        </Link>
      ))}
    </div>
  );
}
