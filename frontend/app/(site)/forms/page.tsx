import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Form to Google Sheets",
  description: "A returns form that adds each request to a Google Sheet as a new row and sends the team chat a message.",
};

/** The form's overview. Like the demo, it's not found in production until a real sheet and chat are connected. */
export default function FormsOverviewPage() {
  const project = findProject("forms", deploymentEnv());
  if (!project) notFound();
  return <ProjectOverview project={project} />;
}
