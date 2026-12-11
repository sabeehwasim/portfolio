import { STATUS_LABELS } from "../copy";
import type { ReportData } from "../metrics";
import { STATUS_DOTS } from "./styles";

/** How many of the period's orders sit in each status now, in the order an order moves through them. */
export function StatusCounts({ counts, labelledBy }: { counts: ReportData["byStatus"]; labelledBy: string }) {
  return (
    <ul aria-labelledby={labelledBy} className="divide-y divide-dw-line">
      {counts.map(({ status, count }) => (
        <li key={status} className="flex items-center gap-2.5 py-2.5">
          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${STATUS_DOTS[status]}`} />
          <span className="font-medium">{STATUS_LABELS[status]}</span>
          <span className="ml-auto font-semibold tabular-nums">{count}</span>
        </li>
      ))}
    </ul>
  );
}
