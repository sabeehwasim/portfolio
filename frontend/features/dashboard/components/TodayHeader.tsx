import { formatLongDate } from "../time";
import { ResetButton } from "./ResetButton";

/** Today's heading row: the store's date, and on the right the copy's lifetime and its reset. */
export function TodayHeader({ today }: { today: string }) {
  return (
    <div className="mb-[18px] flex flex-wrap items-baseline gap-x-3.5 gap-y-3">
      <h1 className="text-[34px] leading-none font-extrabold tracking-[-0.025em]">Today</h1>
      <p className="text-[15px] text-dw-muted">{formatLongDate(today)}</p>
      <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto sm:basis-auto">
        <p className="text-[13px] text-dw-muted">Your demo copy, resets after 24 hours</p>
        <ResetButton />
      </div>
    </div>
  );
}
