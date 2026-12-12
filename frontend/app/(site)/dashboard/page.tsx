import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { TryItLive } from "@/features/dashboard/components/TryItLive";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Orders & inventory dashboard",
  description:
    "A working orders and inventory dashboard for a demo shop: a packing queue, low-stock warnings, spreadsheet import and reports.",
};

/**
 * The dashboard's overview: the write-up, the Today screenshot and the demo video, and a button into the demo. The
 * video's poster is the Reports screen, so the page doesn't show Today twice in a row.
 */
export default function DashboardOverviewPage() {
  const project = findProject("dashboard", deploymentEnv());
  if (!project) notFound();
  return (
    <ProjectOverview
      project={project}
      action={<TryItLive />}
      video={{ webm: "/media/dashboard/demo.webm", mp4: "/media/dashboard/demo.mp4", poster: "/media/dashboard/reports.png" }}
    />
  );
}
