import type { Metadata } from "next";
import { DemoBar } from "@/components/project/DemoBar";
import { PROJECTS } from "@/lib/projects";

const scraper = PROJECTS.find((project) => project.slug === "scraper");

export const metadata: Metadata = { title: "Web scraper demo" };

/** The scraper in the portfolio's own look: it's a tool, not a client's shop. */
export default function ScraperDemoLayout({ children }: LayoutProps<"/scraper/demo">) {
  if (!scraper) throw new Error("The web scraper is missing from the project registry");
  return (
    <>
      <DemoBar project={scraper} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-8 pb-24 sm:px-8">{children}</main>
    </>
  );
}
