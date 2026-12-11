import { changeLabel, formatDollars, formatMoney } from "../copy";
import type { ReportData, Tile } from "../metrics";
import { changeTone } from "./styles";

/** Revenue, orders and average order value for the period, each with its change on the period before. */
export function ReportTiles({ report }: { report: ReportData }) {
  const versus = `the previous ${report.days} days`;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <ReportTile title="Revenue" figure={formatDollars(report.revenue.current)} tile={report.revenue} versus={versus} />
      <ReportTile title="Orders" figure={String(report.orders.current)} tile={report.orders} versus={versus} />
      <ReportTile
        title="Average order value"
        figure={formatMoney(report.averageOrder.current)}
        tile={report.averageOrder}
        versus={versus}
      />
    </div>
  );
}

/** One figure. Its heading comes first in the page, so it is read first, but the figure shows above it. */
function ReportTile({ title, figure, tile, versus }: { title: string; figure: string; tile: Tile; versus: string }) {
  return (
    <section className="flex flex-col rounded-[14px] border border-dw-line bg-dw-surface px-5 pt-[18px] pb-4">
      <h2 className="mt-2 text-[17px] font-bold">{title}</h2>
      <p className="order-first text-[44px] leading-none font-extrabold tracking-[-0.04em] tabular-nums">{figure}</p>
      <p className={`mt-0.5 text-[13px] ${changeTone(tile.changePct)}`}>{changeLabel(tile.changePct, versus)}</p>
    </section>
  );
}
