import { TopBarFrame } from "./TopBar";

/** The top bar while the visitor's copy is looked up: the logo alone, as a first visit shows it. */
export function TopBarSkeleton() {
  return <TopBarFrame />;
}

function Bar({ className }: { className: string }) {
  return <div className={`rounded-md bg-dw-line/70 ${className}`} />;
}

const panel = "rounded-[14px] border border-dw-line bg-dw-surface";

/**
 * Today's layout in outline while the data loads (the free database sleeps when idle and takes a moment to
 * wake), so nothing jumps when it arrives.
 */
export function TodaySkeleton() {
  return (
    <div>
      <p className="sr-only">Loading…</p>
      <div aria-hidden="true">
        <div className="mb-[18px] flex items-end gap-3.5">
          <Bar className="h-[34px] w-28" />
          <Bar className="h-4 w-40" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1.15fr]">
          {[0, 1, 2].map((card) => (
            <div
              key={card}
              className={`${panel} h-[178px] px-5 pt-[18px] ${card === 2 ? "md:col-span-2 lg:col-span-1" : ""}`}
            >
              <Bar className="h-14 w-20" />
              <Bar className="mt-3 h-4 w-36" />
              <Bar className="mt-2 h-3 w-48" />
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
          {[0, 1].map((list) => (
            <div key={list} className={`${panel} h-96`} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** The orders page in outline: heading, filters, and a full page of empty rows at the table's row height. */
export function OrdersSkeleton() {
  return (
    <div>
      <p className="sr-only">Loading…</p>
      <div aria-hidden="true">
        <div className="mb-[18px] flex items-center gap-3.5">
          <Bar className="h-[34px] w-36" />
          <Bar className="ml-auto h-8 w-24" />
        </div>
        <div className={`${panel} h-[90px]`} />
        <div className={`${panel} mt-4`}>
          <div className="flex h-[60px] items-center px-5">
            <Bar className="h-5 w-28" />
          </div>
          {Array.from({ length: 26 }, (_, row) => (
            <div key={row} className="h-12 border-t border-dw-line" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** One order in outline: the heading row, then the items and customer panels side by side on wide screens. */
export function OrderDetailSkeleton() {
  return (
    <div>
      <p className="sr-only">Loading…</p>
      <div aria-hidden="true">
        <Bar className="mb-3 h-4 w-28" />
        <div className="mb-[18px] flex items-center gap-4">
          <Bar className="h-[34px] w-56" />
          <Bar className="h-7 w-24 rounded-full" />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className={`${panel} h-72`} />
          <div className={`${panel} h-60`} />
        </div>
      </div>
    </div>
  );
}

/** The reports page in outline: heading and period switch, three figures, the chart, then the two lists. */
export function ReportsSkeleton() {
  return (
    <div>
      <p className="sr-only">Loading…</p>
      <div aria-hidden="true">
        <div className="mb-[18px] flex items-center gap-3.5">
          <Bar className="h-[34px] w-36" />
          <Bar className="h-4 w-32" />
          <Bar className="ml-auto h-8 w-32" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((tile) => (
            <div key={tile} className={`${panel} h-[122px]`} />
          ))}
        </div>
        <div className={`${panel} mt-4 h-[318px]`} />
        <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className={`${panel} h-[290px]`} />
          <div className={`${panel} h-[290px]`} />
        </div>
      </div>
    </div>
  );
}

/** The import page in outline: the back link and heading, then the file panel beside the column guide. */
export function ImportSkeleton() {
  return (
    <div>
      <p className="sr-only">Loading…</p>
      <div aria-hidden="true">
        <Bar className="mb-3 h-4 w-32" />
        <Bar className="mb-[18px] h-[34px] w-48" />
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className={`${panel} h-[178px]`} />
          <div className={`${panel} h-[252px]`} />
        </div>
      </div>
    </div>
  );
}

/** The inventory page in outline: heading, filters, and a row at the table's row height for each product. */
export function InventorySkeleton() {
  return (
    <div>
      <p className="sr-only">Loading…</p>
      <div aria-hidden="true">
        <div className="mb-[18px] flex items-center gap-3.5">
          <Bar className="h-[34px] w-44" />
          <Bar className="ml-auto h-8 w-24" />
        </div>
        <div className={`${panel} h-[90px]`} />
        <div className={`${panel} mt-4`}>
          <div className="flex h-[60px] items-center px-5">
            <Bar className="h-5 w-28" />
          </div>
          {Array.from({ length: 40 }, (_, row) => (
            <div key={row} className="h-14 border-t border-dw-line" />
          ))}
        </div>
      </div>
    </div>
  );
}
