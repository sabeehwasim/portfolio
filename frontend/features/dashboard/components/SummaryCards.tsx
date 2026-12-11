import Link from "next/link";
import { changeLabel, formatDollars, lowSummary, packSummary } from "../copy";
import type { TodayData } from "../queries/today";
import { MiniBars } from "./MiniBars";

const card =
  "flex flex-col rounded-[14px] border border-dw-line bg-dw-surface px-5 pt-[18px] pb-4 md:min-h-[178px]";
/** The headline figure. It comes after the card's heading in the page, so it is read after it, but shows above it. */
const figure = "order-first self-start text-[56px] leading-none font-extrabold tracking-[-0.04em]";
const cardLink = "mt-auto self-start pt-3 text-[13px] font-bold text-dw-link underline underline-offset-4";

/**
 * Today's three cards: what to pack, what is running low, and this week's sales against last week's. On
 * phones they stack in one column that may be narrower than the sales card would like (`grid-cols-1`): its
 * bars shrink instead of pushing the page sideways.
 */
export function SummaryCards({ toPack, low, sales }: Pick<TodayData, "toPack" | "low" | "sales">) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1.15fr]">
      <TaskCard
        title="Orders to pack"
        count={toPack.count}
        testId="to-pack-count"
        summary={packSummary(toPack.count, toPack.overdue, toPack.dueToday)}
        href="/dashboard/demo/orders?status=to_pack&sort=ship-by"
        linkText="Start packing"
      />
      <TaskCard
        title="Products running low"
        count={low.count}
        testId="low-count"
        summary={lowSummary(low.count, low.soon)}
        href="/dashboard/demo/inventory?low=1"
        linkText="See what to reorder"
      />
      <section className={`${card} md:col-span-2 lg:col-span-1`}>
        <div className="flex items-end gap-3.5">
          <div className="flex flex-col">
            <h2 className="mt-2 text-[17px] font-bold">Sales this week</h2>
            <p className={figure}>{formatDollars(sales.thisWeekCents)}</p>
            <p className={`mt-0.5 text-[13px] ${changeTone(sales.changePct)}`}>
              {changeLabel(sales.changePct, "last week")}
            </p>
          </div>
          <div className="ml-auto w-[119px] min-w-0">
            <MiniBars days={sales.days} />
          </div>
        </div>
        <Link href="/dashboard/demo/reports" className={cardLink}>
          Open reports
        </Link>
      </section>
    </div>
  );
}

/** A count to act on, highlighted while there is something to do. */
function TaskCard({
  title,
  count,
  testId,
  summary,
  href,
  linkText,
}: {
  title: string;
  count: number;
  testId: string;
  summary: string;
  href: string;
  linkText: string;
}) {
  return (
    <section className={card}>
      <h2 className="mt-2 text-[17px] font-bold">{title}</h2>
      <p data-testid={testId} className={`${figure} ${count > 0 ? "dw-highlight -ml-1.5 px-1.5" : ""}`}>
        {count}
      </p>
      <p className="mt-0.5 text-[13px] text-dw-muted">{summary}</p>
      <Link href={href} className={cardLink}>
        {linkText}
      </Link>
    </section>
  );
}

/** The words say up or down; the colour repeats it. */
function changeTone(pct: number | null): string {
  if (pct === null || pct === 0) return "text-dw-muted";
  return pct > 0 ? "font-semibold text-dw-ok" : "font-semibold text-dw-danger";
}
