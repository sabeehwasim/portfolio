import Link from "next/link";
import { STAFF_DAYS_AHEAD } from "../slots";
import { addDays, formatLongDate } from "../time";
import { fernButton, field, outlineButton } from "./styles";

const href = (date: string) => `/booking/demo/calendar?date=${date}`;

/** The day's date, Previous day, Today, Next day and a date field, inside 60 days either side of today. */
export function CalendarHeader({ date, today }: { date: string; today: string }) {
  const first = addDays(today, -STAFF_DAYS_AHEAD);
  const last = addDays(today, STAFF_DAYS_AHEAD);
  const previous = addDays(date, -1);
  const next = addDays(date, 1);
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="font-semibold text-fl-fern">{date === today ? "Today" : "Staff calendar"}</p>
        <h1 className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[32px]">
          {formatLongDate(date)}
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Days" className="flex gap-2">
          <DayLink href={previous >= first ? href(previous) : null} label="Previous day" />
          <Link href={href(today)} aria-current={date === today ? "date" : undefined} className={`${outlineButton} py-2`}>
            Today
          </Link>
          <DayLink href={next <= last ? href(next) : null} label="Next day" />
        </nav>
        <form action="/booking/demo/calendar" className="flex items-center gap-2">
          <label htmlFor="calendar-date" className="sr-only">
            Go to a date
          </label>
          <input
            id="calendar-date"
            type="date"
            name="date"
            min={first}
            max={last}
            defaultValue={date}
            className={`${field} w-auto py-1.5`}
          />
          <button type="submit" className={`${fernButton} py-2`}>
            Go
          </button>
        </form>
      </div>
    </header>
  );
}

function DayLink({ href: to, label }: { href: string | null; label: string }) {
  if (!to) {
    return (
      <span aria-disabled="true" className={`${outlineButton} py-2 text-fl-muted/60`}>
        {label}
      </span>
    );
  }
  return (
    <Link href={to} className={`${outlineButton} py-2`}>
      {label}
    </Link>
  );
}
