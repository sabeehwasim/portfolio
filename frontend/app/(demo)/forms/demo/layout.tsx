import type { Metadata } from "next";
import Link from "next/link";
import { DotwellMark } from "@/components/demo/DotwellMark";
import { bricolage } from "@/components/demo/bricolage";
import { DemoBar } from "@/components/project/DemoBar";
import { PROJECTS } from "@/lib/projects";

const forms = PROJECTS.find((project) => project.slug === "forms");

export const metadata: Metadata = { title: "Returns form demo" };

/** Dotwell's returns page: the portfolio's demo bar, Dotwell's own bar (as on the team board), then the page. */
export default function FormsDemoLayout({ children }: LayoutProps<"/forms/demo">) {
  if (!forms) throw new Error("The form to Google Sheets is missing from the project registry");
  return (
    <>
      <DemoBar project={forms} />
      <div className={`${bricolage.variable} flex flex-1 flex-col bg-dw-page font-dw text-[15px] text-dw-ink`}>
        <header className="border-b border-dw-line bg-dw-surface">
          <div className="mx-auto flex h-14 max-w-[1280px] items-center px-5 md:px-8 lg:h-[59px] xl:px-15">
            <Link href="/forms/demo" className="flex items-center gap-2.5 text-lg font-extrabold tracking-[-0.01em]">
              <DotwellMark />
              Dotwell
              <span className="font-medium text-dw-muted">· Returns</span>
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 pt-8 pb-24 md:px-8 xl:px-15">{children}</main>
      </div>
    </>
  );
}
