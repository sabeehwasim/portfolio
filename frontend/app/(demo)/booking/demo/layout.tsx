import type { Metadata } from "next";
import { Suspense } from "react";
import { figtree } from "@/components/demo/figtree";
import { DemoBar } from "@/components/project/DemoBar";
import { DemoTopBar } from "@/features/booking/components/DemoTopBar";
import { FeedbackProvider, FeedbackRegion } from "@/features/booking/components/Feedback";
import { TopBarSkeleton } from "@/features/booking/components/skeletons";
import { PROJECTS } from "@/lib/projects";

const booking = PROJECTS.find((project) => project.slug === "booking");

// A template replaces the root's, so sub-pages carry the site's name too: "Calendar | Booking demo | Sabeeh Wasim".
export const metadata: Metadata = {
  title: { default: "Booking demo", template: "%s | Booking demo | Sabeeh Wasim" },
};

/** Every page of the Fernlow demo: the portfolio's demo bar, Fernlow's own bar, then the page. */
export default function BookingDemoLayout({ children }: LayoutProps<"/booking/demo">) {
  if (!booking) throw new Error("The booking demo is missing from the project registry");
  return (
    <>
      <DemoBar project={booking} />
      <div className={`${figtree.variable} fl-scope flex flex-1 flex-col bg-fl-page font-fl text-[15px] text-fl-ink`}>
        <Suspense fallback={<TopBarSkeleton />}>
          <DemoTopBar />
        </Suspense>
        <FeedbackProvider>
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-6 pb-24 sm:px-8 sm:pt-9 xl:px-15">{children}</main>
          <FeedbackRegion />
        </FeedbackProvider>
      </div>
    </>
  );
}
