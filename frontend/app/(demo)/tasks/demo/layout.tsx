import type { Metadata } from "next";
import { bricolage } from "@/components/demo/bricolage";
import { DemoBar } from "@/components/project/DemoBar";
import { TasksBar } from "@/features/tasks/components/TasksBar";
import { PROJECTS } from "@/lib/projects";

const tasks = PROJECTS.find((project) => project.slug === "tasks");

export const metadata: Metadata = { title: "Team board demo" };

/** The board in Dotwell's look: the portfolio's demo bar, Dotwell's own bar, then the page. */
export default function TasksDemoLayout({ children }: LayoutProps<"/tasks/demo">) {
  if (!tasks) throw new Error("The team board is missing from the project registry");
  return (
    <>
      <DemoBar project={tasks} />
      <div className={`${bricolage.variable} flex flex-1 flex-col bg-dw-page font-dw text-sm text-dw-ink`}>
        <TasksBar />
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 pt-8 pb-24 md:px-8 xl:px-15">{children}</main>
      </div>
    </>
  );
}
