import type { Metadata } from "next";
import { bricolage } from "@/components/demo/bricolage";
import { DemoBar } from "@/components/project/DemoBar";
import { InvoicesBar } from "@/features/invoices/components/InvoicesBar";
import { PROJECTS } from "@/lib/projects";

const invoices = PROJECTS.find((project) => project.slug === "invoices");

export const metadata: Metadata = { title: "Invoice converter demo" };

/** The converter in Dotwell's look: the portfolio's demo bar, Dotwell's own bar, then the page. */
export default function InvoicesDemoLayout({ children }: LayoutProps<"/invoices/demo">) {
  if (!invoices) throw new Error("The invoice converter is missing from the project registry");
  return (
    <>
      <DemoBar project={invoices} />
      <div className={`${bricolage.variable} flex flex-1 flex-col bg-dw-page font-dw text-sm text-dw-ink tabular-nums`}>
        <InvoicesBar />
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 pt-8 pb-24 md:px-8 xl:px-15">{children}</main>
      </div>
    </>
  );
}
