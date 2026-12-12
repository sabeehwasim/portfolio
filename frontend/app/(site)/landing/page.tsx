import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Landing page",
  description:
    "A launch page for a fictional sourdough gadget, with a live forecast drawn in SVG and a waitlist form checked in the browser and on the server.",
};

/**
 * The launch page's overview: the write-up, the hero screenshot and the demo video, and a link to the page itself.
 * The video's poster is the form's error messages, so the page doesn't show the hero twice in a row.
 */
export default function LandingOverviewPage() {
  const project = findProject("landing", deploymentEnv());
  if (!project) notFound();
  return (
    <ProjectOverview
      project={project}
      video={{ webm: "/media/landing/demo.webm", mp4: "/media/landing/demo.mp4", poster: "/media/landing/form-errors.png" }}
    />
  );
}
