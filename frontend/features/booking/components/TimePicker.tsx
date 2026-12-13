import Link from "next/link";
import { useId } from "react";
import { TIME_ZONE_NOTE } from "../copy";
import type { DayState, FreeTime } from "../slots";
import { formatLongDate, formatShortDay, formatTime, studioMinutes } from "../time";

const PARTS = [
  { name: "Morning", from: 0, to: 12 * 60 },
  { name: "Afternoon", from: 12 * 60, to: 17 * 60 },
  { name: "Evening", from: 17 * 60, to: 24 * 60 },
] as const;

const DAY_WORDS: Record<Exclude<DayState["state"], "open">, string> = {
  full: "Full",
  closed: "Closed",
  off: "Off",
  outside: "Not yet",
};

const freeTimesText = (free: number) => `${free} free ${free === 1 ? "time" : "times"}`;

/**
 * The time step: a strip of seven days, then the chosen day's free times grouped by part of the day. Every choice is
 * a link, so the step works without scripts and the address holds it. Days without a free time say why in words and
 * can't be chosen.
 */
export function TimePicker({
  days,
  date,
  times,
  hrefForDate,
  hrefForTime,
  earlierHref,
  laterHref,
}: {
  days: DayState[];
  date: string;
  times: FreeTime[];
  hrefForDate: (date: string) => string;
  hrefForTime: (start: Date) => string;
  earlierHref: string | null;
  laterHref: string | null;
}) {
  const weekHasTimes = days.some((day) => day.state === "open");
  const chosen = days.find((day) => day.date === date);
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold">
          {formatShortDay(days[0].date)} to {formatShortDay(days[days.length - 1].date)}
        </p>
        <div className="flex gap-2">
          <WeekLink href={earlierHref} label="Earlier" />
          <WeekLink href={laterHref} label="Later" />
        </div>
      </div>
      <ul
        aria-label="Days"
        className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin] sm:grid sm:grid-cols-7 sm:overflow-visible"
      >
        {days.map((day) => (
          <li key={day.date} className="min-w-[68px] flex-1">
            <DayCell day={day} current={day.date === date} href={hrefForDate(day.date)} />
          </li>
        ))}
      </ul>

      <div className="mt-6">
        {!weekHasTimes ? (
          <div className="rounded-xl bg-fl-page px-4 py-5">
            <p className="font-semibold">No free times this week.</p>
            {laterHref && (
              <Link href={laterHref} className="mt-1 inline-block font-semibold text-fl-fern underline underline-offset-4">
                Show the next week
              </Link>
            )}
          </div>
        ) : times.length === 0 ? (
          <p className="rounded-xl bg-fl-page px-4 py-5 font-semibold">{noTimesText(chosen, date)}</p>
        ) : (
          <div className="space-y-5">
            <h3 className="text-[17px] font-bold">{formatLongDate(date)}</h3>
            {PARTS.map((part) => (
              <TimeGroup
                key={part.name}
                name={part.name}
                times={times.filter((t) => {
                  const minutes = studioMinutes(t.startsAt);
                  return minutes >= part.from && minutes < part.to;
                })}
                hrefForTime={hrefForTime}
              />
            ))}
          </div>
        )}
        <p className="mt-5 text-[13px] text-fl-muted">{TIME_ZONE_NOTE}</p>
      </div>
    </div>
  );
}

function noTimesText(day: DayState | undefined, date: string): string {
  const when = formatLongDate(date);
  if (day?.state === "closed") return `The studio is closed on ${when}.`;
  if (day?.state === "off") return `This stylist is off on ${when}.`;
  return `No free times on ${when}.`;
}

function WeekLink({ href, label }: { href: string | null; label: string }) {
  const look = "rounded-lg border border-fl-line px-3 py-1.5 text-[13px] font-semibold";
  if (!href) {
    return (
      <span aria-disabled="true" className={`${look} text-fl-muted/60`}>
        {label}
      </span>
    );
  }
  return (
    <Link href={href} className={`${look} bg-fl-surface hover:border-fl-fern hover:text-fl-fern`}>
      {label}
    </Link>
  );
}

function DayCell({ day, current, href }: { day: DayState; current: boolean; href: string }) {
  const [weekday, monthDay] = formatShortDay(day.date).split(", ");
  const dayNumber = monthDay.split(" ")[1];
  const face = (
    <>
      <span className="text-[12px] font-semibold">{weekday}</span>
      <span className="text-[20px] leading-tight font-bold tabular-nums">{dayNumber}</span>
      <span className="text-[12px]">{day.state === "open" ? `${day.free} free` : DAY_WORDS[day.state]}</span>
    </>
  );
  const look = "relative flex h-full flex-col items-center rounded-xl border px-1 py-2";
  if (day.state !== "open") {
    return (
      <span aria-disabled="true" className={`${look} border-transparent bg-fl-page text-fl-muted`}>
        <span className="sr-only">{formatLongDate(day.date)}: </span>
        {face}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-current={current ? "date" : undefined}
      aria-label={`${formatLongDate(day.date)}, ${freeTimesText(day.free)}`}
      className={`${look} ${
        current
          ? "border-fl-fern bg-fl-fern text-white"
          : "border-fl-line bg-fl-surface text-fl-ink hover:border-fl-fern"
      }`}
    >
      {face}
    </Link>
  );
}

function TimeGroup({
  name,
  times,
  hrefForTime,
}: {
  name: string;
  times: FreeTime[];
  hrefForTime: (start: Date) => string;
}) {
  const id = useId();
  if (times.length === 0) return null;
  return (
    <div role="group" aria-labelledby={id}>
      <h4 id={id} className="text-[13px] font-semibold text-fl-muted">
        {name}
      </h4>
      <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {times.map((time) => (
          <li key={time.startsAt.toISOString()}>
            <Link
              href={hrefForTime(time.startsAt)}
              className="flex h-11 items-center justify-center rounded-lg border border-fl-line bg-fl-surface font-semibold tabular-nums hover:border-fl-fern hover:bg-fl-fern-soft"
            >
              {formatTime(time.startsAt)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
