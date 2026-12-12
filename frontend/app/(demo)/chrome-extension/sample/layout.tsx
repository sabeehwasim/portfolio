import type { Metadata } from "next";
import { bricolage } from "@/components/demo/bricolage";
import { DemoBar } from "@/components/project/DemoBar";
import { PROJECTS } from "@/lib/projects";

const extension = PROJECTS.find((project) => project.slug === "chrome-extension");

export const metadata: Metadata = { title: "Table Export sample" };

/** A page of Dotwell's to try the extension on: the portfolio's demo bar, then Dotwell's own look. */
export default function ExtensionSampleLayout({ children }: LayoutProps<"/chrome-extension/sample">) {
  if (!extension) throw new Error("The Chrome extension is missing from the project registry");
  return (
    <>
      <DemoBar project={extension} />
      <div className={`${bricolage.variable} flex flex-1 flex-col bg-dw-page font-dw text-dw-ink`}>
        <main className="mx-auto w-full max-w-5xl flex-1 px-5 pt-8 pb-24 sm:px-8">{children}</main>
      </div>
    </>
  );
}
