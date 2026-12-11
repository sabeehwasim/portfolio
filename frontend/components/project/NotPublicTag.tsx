import type { Project } from "@/lib/projects";

/** Shown next to hidden projects, which only appear on previews and in development. */
export function NotPublicTag({ project }: { project: Project }) {
  if (project.status !== "hidden") return null;
  return (
    <span className="ml-2 inline-block rounded-full bg-[#fff1c2] px-2 py-0.5 align-middle text-[11px] font-medium text-[#5c4300]">
      Not public yet
    </span>
  );
}
