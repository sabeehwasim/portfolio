import type { TodayData } from "../queries/today";
import { RunningLowList } from "./RunningLowList";
import { SummaryCards } from "./SummaryCards";
import { TodayHeader } from "./TodayHeader";
import { ToPackList } from "./ToPackList";

/** Today: the heading, the three cards, then the two lists to act on, side by side on wide screens. */
export function TodayView({ data, now }: { data: TodayData; now: Date }) {
  return (
    <>
      <TodayHeader today={data.today} />
      <SummaryCards toPack={data.toPack} low={data.low} sales={data.sales} />
      <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-[1.35fr_1fr]">
        <ToPackList toPack={data.toPack} today={data.today} now={now} />
        <RunningLowList low={data.low} />
      </div>
    </>
  );
}
