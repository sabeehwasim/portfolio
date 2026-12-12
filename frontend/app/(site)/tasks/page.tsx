import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Task board",
  description:
    "A team board whose cards and columns move with a mouse, a finger or the keyboard, with editing, filters, undo and saving in the browser.",
};

/**
 * The task board's overview: the write-up, the board's screenshot and the demo video, and a link into the board.
 * The video's poster is an open card, so the page doesn't show the board twice in a row.
 */
export default function TasksOverviewPage() {
  const project = findProject("tasks", deploymentEnv());
  if (!project) notFound();
  return (
    <ProjectOverview
      project={project}
      video={{ webm: "/media/tasks/demo.webm", mp4: "/media/tasks/demo.mp4", poster: "/media/tasks/card-open.png" }}
    />
  );
}
