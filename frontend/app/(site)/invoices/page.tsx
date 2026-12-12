import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Invoices to Excel",
  description:
    "A working converter that turns supplier PDF invoices into one Excel file: line items read with layout rules, totals checked, US and European formats.",
};

/**
 * The invoice converter's overview: the write-up, the results screenshot and the demo video, and a link into the
 * converter, which needs nothing set up first. The video's poster is an opened invoice, so the page doesn't show the
 * results twice in a row.
 */
export default function InvoicesOverviewPage() {
  const project = findProject("invoices", deploymentEnv());
  if (!project) notFound();
  return (
    <ProjectOverview
      project={project}
      video={{ webm: "/media/invoices/demo.webm", mp4: "/media/invoices/demo.mp4", poster: "/media/invoices/invoice-open.png" }}
    />
  );
}
