import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectOverview } from "@/components/project/ProjectOverview";
import { TryItLive } from "@/features/booking/components/TryItLive";
import { deploymentEnv } from "@/lib/env";
import { findProject } from "@/lib/projects";

export const metadata: Metadata = {
  title: "Booking system",
  description:
    "A working online booking system for a demo hair studio: free times only, a staff day calendar, settings for services and hours, and booking emails.",
};

/**
 * The booking system's overview: the write-up, the staff calendar and the demo video, and a button that opens the
 * visitor's copy at the first booking step. The video's poster is the time step, so the page doesn't show the
 * calendar twice in a row.
 */
export default function BookingOverviewPage() {
  const project = findProject("booking", deploymentEnv());
  if (!project) notFound();
  return (
    <ProjectOverview
      project={project}
      action={<TryItLive />}
      video={{ webm: "/media/booking/demo.webm", mp4: "/media/booking/demo.mp4", poster: "/media/booking/times.png" }}
    />
  );
}
