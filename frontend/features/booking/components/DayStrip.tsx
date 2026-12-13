import Link from "next/link";
import { formatLongDate, formatShortDay } from "../time";

/** The week around the calendar's day, with each day's number of appointments. */
export function DayStrip({
  counts,
  date,
  today,
  first,
  last,
}: {
  counts: { date: string; count: number }[];
  date: string;
  today: string;
  first: string;
  last: string;
}) {
  return (
    <ul aria-label="This week" className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible">
      {counts.map(({ date: day, count }) => {
        const [weekday, monthDay] = formatShortDay(day).split(", ");
        const current = day === date;
        const label = `${formatLongDate(day)}, ${count} ${count === 1 ? "appointment" : "appointments"}`;
        const face = (
          <>
            <span className="text-[12px] font-semibold">
              {weekday}
              {day === today && <span className="ml-1 rounded bg-fl-fern-soft px-1 text-fl-fern">Today</span>}
            </span>
            <span className="text-[15px] font-bold">{monthDay}</span>
            <span className="text-[12px]">{count} booked</span>
          </>
        );
        const look = "relative flex min-w-[92px] flex-col rounded-xl border px-3 py-2";
        return (
          <li key={day}>
            {day < first || day > last ? (
              <span aria-disabled="true" className={`${look} border-transparent bg-fl-page text-fl-muted`}>
                {face}
              </span>
            ) : (
              <Link
                href={`/booking/demo/calendar?date=${day}`}
                aria-current={current ? "date" : undefined}
                aria-label={label}
                className={`${look} ${
                  current ? "border-fl-fern bg-fl-fern text-white" : "border-fl-line bg-fl-surface hover:border-fl-fern"
                }`}
              >
                {face}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
