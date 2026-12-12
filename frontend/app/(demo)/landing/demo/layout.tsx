import type { Metadata } from "next";
import { DemoBar } from "@/components/project/DemoBar";
import { figtree, youngSerif } from "@/features/landing/fonts";
import { PROJECTS } from "@/lib/projects";

const landing = PROJECTS.find((project) => project.slug === "landing");

export const metadata: Metadata = { title: "Leavenly launch page demo" };

/**
 * Leavenly's launch page in its own look: the portfolio's demo bar, then the page in flour, rye and linen blue.
 * Focus rings take the brand's linen blue too.
 */
export default function LandingDemoLayout({ children }: LayoutProps<"/landing/demo">) {
  if (!landing) throw new Error("The landing page is missing from the project registry");
  return (
    <>
      <DemoBar project={landing} />
      <div
        className={`${youngSerif.variable} ${figtree.variable} flex flex-1 flex-col bg-lv-flour font-lv text-[17px] leading-[1.55] text-lv-rye sm:text-[18px] [&_:focus-visible]:outline-lv-linen`}
      >
        {children}
      </div>
    </>
  );
}
