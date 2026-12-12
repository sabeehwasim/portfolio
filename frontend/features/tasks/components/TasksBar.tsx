import Link from "next/link";
import { DotwellMark } from "@/components/demo/DotwellMark";

/** Dotwell's bar over the board: the logo and what this screen is, as on the other Dotwell demos. */
export function TasksBar() {
  return (
    <header className="border-b border-dw-line bg-dw-surface">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center px-5 md:px-8 lg:h-[59px] xl:px-15">
        <Link href="/tasks/demo" className="flex items-center gap-2.5 text-lg font-extrabold tracking-[-0.01em]">
          <DotwellMark />
          Dotwell
          <span className="font-medium text-dw-muted">· Team board</span>
        </Link>
      </div>
    </header>
  );
}
