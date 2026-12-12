import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { demoBlueprint, playgroundUrl, pluginSource } from "@/features/wordpress/blueprint";
import { TryInWordPress } from "@/features/wordpress/components/TryInWordPress";
import { downloadSize } from "@/lib/downloads";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "WordPress plugin",
  description:
    "A WordPress plugin that shows a shop's opening hours and special days, and tells visitors whether it's open right now. Try it in a real WordPress site in your browser.",
};

/** The plugin's folder zipped, made by `npm run downloads`. */
const DOWNLOAD = "/downloads/sw-opening-hours.zip";

/**
 * The WordPress plugin's overview: the bakery's page as a visitor sees it, the video of the owner giving today a
 * late opening, the demo site to start in the browser, the download, and the write-up. The demo site installs the
 * plugin from this deployment's own commit, so it runs the code this page describes.
 */
export default function WordPressPluginOverviewPage() {
  const project = findProject("wordpress-plugin", deploymentEnv());
  if (!project) notFound();
  return (
    <ProjectOverview
      project={project}
      video={{
        webm: "/media/wordpress-plugin/demo.webm",
        mp4: "/media/wordpress-plugin/demo.mp4",
        poster: "/media/wordpress-plugin/settings.png",
      }}
    >
      <TryInWordPress
        playground={playgroundUrl(demoBlueprint(pluginSource(process.env)))}
        download={{ href: DOWNLOAD, size: downloadSize(DOWNLOAD) }}
      />
    </ProjectOverview>
  );
}
