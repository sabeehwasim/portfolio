import Link from "next/link";
import type { ReportData } from "../metrics";
import { reportsHref } from "../params";
import { formatMonthDay } from "../time";
import { BarChart } from "./BarChart";
import { BarList } from "./BarList";
import { ReportTiles } from "./ReportTiles";
import { StatusCounts } from "./StatusCounts";

const panel = "rounded-[14px] border border-dw-line bg-dw-surface";
const REVENUE_ID = "reports-revenue";
const TOP_ID = "reports-top-products";
const STATUS_ID = "reports-statuses";

/**
 * The reports page: the period and its dates, the three headline figures, revenue per day against the period
 * before, then the best sellers and where the period's orders stand now.
 */
export function ReportsView({ report }: { report: ReportData }) {
  const { days, byDay } = report;
  return (
    <>
      <div className="mb-[18px] flex flex-wrap items-baseline gap-x-3.5 gap-y-3">
        <h1 className="text-[34px] leading-none font-extrabold tracking-[-0.025em]">Reports</h1>
        <p className="text-[15px] text-dw-muted">
          {`${formatMonthDay(byDay[0].date)} to ${formatMonthDay(byDay[byDay.length - 1].date)}`}
        </p>
        <PeriodSwitch days={days} />
      </div>
      <ReportTiles report={report} />
      <section aria-labelledby={REVENUE_ID} className={`${panel} mt-4 px-5 pt-[18px] pb-4`}>
        <div className="mb-5 flex flex-wrap items-baseline gap-x-5 gap-y-1.5">
          <h2 id={REVENUE_ID} className="text-[17px] font-bold">
            Revenue per day
          </h2>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-dw-muted">
            <Key className="bg-dw-ink">{`Last ${days} days`}</Key>
            <Key className="bg-[#d3d9e0]">{`The ${days} days before`}</Key>
          </p>
        </div>
        <BarChart days={days} byDay={byDay} />
      </section>
      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section aria-labelledby={TOP_ID} className={`${panel} px-5 py-[18px]`}>
          <h2 id={TOP_ID} className="mb-4 text-[17px] font-bold">
            Top products
          </h2>
          <BarList products={report.topProducts} labelledBy={TOP_ID} emptyText={`No sales in these ${days} days.`} />
        </section>
        <section aria-labelledby={STATUS_ID} className={`${panel} px-5 pt-[18px] pb-2`}>
          <h2 id={STATUS_ID} className="text-[17px] font-bold">
            Orders by status
          </h2>
          <p className="mt-0.5 text-[13px] text-dw-muted">{`Orders placed in these ${days} days, by where they are now.`}</p>
          <StatusCounts counts={report.byStatus} labelledBy={STATUS_ID} />
        </section>
      </div>
    </>
  );
}

/** Two links, because the period lives in the URL; the chosen one is marked as the current page. */
function PeriodSwitch({ days }: { days: 7 | 30 }) {
  return (
    <div role="group" aria-label="Period" className="flex rounded-lg border border-dw-line bg-dw-surface p-[3px] sm:ml-auto">
      {([7, 30] as const).map((option) => {
        const current = option === days;
        return (
          <Link
            key={option}
            href={reportsHref(option)}
            aria-current={current ? "page" : undefined}
            className={`rounded-md px-3 py-1 text-[13px] font-semibold whitespace-nowrap ${
              current ? "bg-dw-ink text-white" : "text-dw-muted hover:text-dw-ink"
            }`}
          >
            {`${option} days`}
          </Link>
        );
      })}
    </div>
  );
}

/** A chart key: a small square in the series' colour and its name. */
function Key({ className, children }: { className: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={`size-2.5 rounded-[2px] ${className}`} />
      {children}
    </span>
  );
}
