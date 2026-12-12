import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Web scraper",
  description:
    "A scraper for a practice bookshop: watch each request and each book come in, then download the prices and stock as an Excel or CSV file.",
};

/**
 * The web scraper's overview: the write-up, the finished table's screenshot and the demo video, and a link to run it.
 * The video's poster is a run in progress, so the page doesn't show the finished table twice in a row.
 */
export default function ScraperOverviewPage() {
  const project = findProject("scraper", deploymentEnv());
  if (!project) notFound();
  return (
    <ProjectOverview
      project={project}
      video={{ webm: "/media/scraper/demo.webm", mp4: "/media/scraper/demo.mp4", poster: "/media/scraper/running.png" }}
    />
  );
}
