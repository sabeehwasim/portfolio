import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { Suspense } from "react";
import { DemoBar } from "@/components/project/DemoBar";
import { FeedbackProvider, FeedbackRegion } from "@/features/dashboard/components/Feedback";
import { TopBarSkeleton } from "@/features/dashboard/components/skeletons";
import { TopBar } from "@/features/dashboard/components/TopBar";
import { PROJECTS } from "@/lib/projects";

// Loaded here only, so the portfolio pages never download it. Optical sizes tighten the big numbers and headings.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-bricolage",
  display: "swap",
});

const dashboard = PROJECTS.find((project) => project.slug === "dashboard");

// A template replaces the root's, so sub-pages carry the site's name too: "Orders | Dashboard demo | Sabeeh Wasim".
export const metadata: Metadata = {
  title: { default: "Dashboard demo", template: "%s | Dashboard demo | Sabeeh Wasim" },
};

/** Every page of the Dotwell demo: the portfolio's demo bar, Dotwell's own bar, then the page. */
export default function DemoLayout({ children }: LayoutProps<"/dashboard/demo">) {
  if (!dashboard) throw new Error("The dashboard is missing from the project registry");
  return (
    <>
      <DemoBar project={dashboard} />
      <div className={`${bricolage.variable} flex flex-1 flex-col bg-dw-page font-dw text-sm text-dw-ink tabular-nums`}>
        <Suspense fallback={<TopBarSkeleton />}>
          <TopBar />
        </Suspense>
        <FeedbackProvider>
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 pt-6 pb-24 md:px-8 xl:px-15">{children}</main>
          <FeedbackRegion />
        </FeedbackProvider>
      </div>
    </>
  );
}
