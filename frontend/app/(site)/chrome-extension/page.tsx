import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { InstallExtension } from "@/features/extension/components/InstallExtension";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Chrome extension",
  description:
    "A Chrome extension that copies any table on a web page into Excel, Google Sheets or a CSV file, and sends nothing anywhere.",
};

/**
 * The Chrome extension's overview: the panel's screenshot, the demo video, how to install it from the download, and
 * the write-up. The video's poster is picking a table on the page, so the page doesn't show the panel twice in a row.
 */
export default function ChromeExtensionOverviewPage() {
  const project = findProject("chrome-extension", deploymentEnv());
  if (!project) notFound();
  return (
    <ProjectOverview
      project={project}
      video={{
        webm: "/media/chrome-extension/demo.webm",
        mp4: "/media/chrome-extension/demo.mp4",
        poster: "/media/chrome-extension/pick.png",
      }}
    >
      <InstallExtension />
    </ProjectOverview>
  );
}
