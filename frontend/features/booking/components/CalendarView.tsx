import { weekOf } from "../calendar-layout";
import type { CalendarDay } from "../queries/calendar";
import { STAFF_DAYS_AHEAD } from "../slots";
import { addDays } from "../time";
import { CalendarGrid } from "./CalendarGrid";
import { CalendarHeader } from "./CalendarHeader";
import { DayStrip } from "./DayStrip";

/** The staff calendar page: the day's header, its week, and the grid. */
export function CalendarView({
  day,
  counts,
  today,
  now,
}: {
  day: CalendarDay;
  counts: { date: string; count: number }[];
  today: string;
  now: Date;
}) {
  return (
    <div className="space-y-5">
      <CalendarHeader date={day.date} today={today} />
      <DayStrip
        counts={counts}
        date={day.date}
        today={today}
        first={addDays(today, -STAFF_DAYS_AHEAD)}
        last={addDays(today, STAFF_DAYS_AHEAD)}
      />
      <CalendarGrid day={day} now={now} />
    </div>
  );
}

export { weekOf };
