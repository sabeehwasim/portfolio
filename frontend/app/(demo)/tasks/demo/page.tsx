import { TaskBoard } from "@/features/tasks/components/TaskBoard";

export default function TasksDemoPage() {
  return (
    <>
      <div className="max-w-2xl">
        <h1 className="text-[28px] leading-tight font-extrabold tracking-[-0.025em] text-balance sm:text-[34px]">
          {"Plan the shop's week"}
        </h1>
        <p className="mt-3 text-[15px] text-pretty text-dw-muted">
          Drag cards between columns, or open a card to edit it. Your board is saved in this browser.
        </p>
      </div>
      <TaskBoard />
    </>
  );
}
