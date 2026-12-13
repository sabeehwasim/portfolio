import Link from "next/link";
import { blockPosition, statusOf, STATUS_WORDS } from "../calendar-layout";
import type { CalendarAppointment, CalendarColumn, CalendarDay } from "../queries/calendar";
import type { Span } from "../slots";
import { staffColour } from "../staff-colours";
import { formatClock, formatShortDay, formatTime, formatTimeRange, studioDate, studioMinutes } from "../time";
import { StatusIcon, StatusLabel } from "./StatusLabel";
import { panel } from "./styles";

/** One quarter hour's height on the grid, in pixels. */
const QUARTER_PX = 16;
const TIME_COLUMN_PX = 64;
const COLUMN_MIN_PX = 140;

const firstName = (name: string) => name.split(/\s+/)[0];
const names = new Intl.ListFormat("en-US", { type: "conjunction" });

/** "9:00 to 10:00 AM, Cut and finish, Ada Ashby, with Maya Okafor, Done": a block's name for screen readers. */
function blockName(a: CalendarAppointment, staffName: string, now: Date): string {
  const status = STATUS_WORDS[statusOf(a, now)];
  return `${formatTimeRange(a.startsAt, a.endsAt)}, ${a.serviceName}, ${a.customerName}, with ${staffName}, ${status}`;
}

const appointmentHref = (ref: string) => `/booking/demo/calendar/${ref}`;

/**
 * The staff calendar's day: a column per stylist who works or has appointments, a time column, time outside a
 * stylist's hours shaded, a block per appointment, and the current time on today. Cancelled appointments take no
 * room; they're listed under the grid.
 */
export function CalendarGrid({ day, now }: { day: CalendarDay; now: Date }) {
  const hasAppointments = day.columns.some((column) => column.appointments.length > 0);
  const staffNames = new Map(day.columns.map((c) => [c.staff.id, c.staff.name]));
  return (
    <div className="space-y-4">
      {day.closed && (
        <p className="rounded-xl border border-fl-danger/30 bg-fl-danger/5 px-4 py-3 font-semibold text-fl-danger">
          The studio is closed on {formatShortDay(day.date)}
          {day.closed.reason ? `: ${day.closed.reason}` : "."}
        </p>
      )}
      {(day.offToday.length > 0 || !hasAppointments) && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-fl-muted">
          {day.offToday.length > 0 && <p>Off today: {names.format(day.offToday.map(firstName))}</p>}
          {!hasAppointments && <p className="font-semibold text-fl-ink">No appointments on this day</p>}
        </div>
      )}
      {day.columns.length > 0 && <Grid day={day} now={now} staffNames={staffNames} />}
      {day.cancelled.length > 0 && (
        <section aria-labelledby="cancelled-heading" className={`${panel} p-5`}>
          <h2 id="cancelled-heading" className="font-bold">
            Cancelled ({day.cancelled.length})
          </h2>
          <ul className="mt-2 divide-y divide-fl-line">
            {day.cancelled.map((a) => (
              <li key={a.id}>
                <Link
                  href={appointmentHref(a.ref)}
                  aria-label={blockName(a, a.staffName, now)}
                  className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2.5 hover:text-fl-fern"
                >
                  <span className="w-40 shrink-0 font-semibold tabular-nums line-through decoration-fl-muted">
                    {formatTimeRange(a.startsAt, a.endsAt)}
                  </span>
                  <span className="font-semibold">{a.customerName}</span>
                  <span className="text-fl-muted">
                    {a.serviceName}, with {a.staffName}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Grid({ day, now, staffNames }: { day: CalendarDay; now: Date; staffNames: Map<number, string> }) {
  const quarters = (day.rows.ends - day.rows.starts) / 15;
  const height = quarters * QUARTER_PX;
  const nowMinutes = studioDate(now) === day.date ? studioMinutes(now) : null;
  const nowTop =
    nowMinutes !== null && nowMinutes >= day.rows.starts && nowMinutes <= day.rows.ends
      ? ((nowMinutes - day.rows.starts) / 15) * QUARTER_PX
      : null;
  const columns = `${TIME_COLUMN_PX}px repeat(${day.columns.length}, minmax(${COLUMN_MIN_PX}px, 1fr))`;
  return (
    <div className={`${panel} overflow-x-auto`}>
      <div
        className="grid"
        style={{ gridTemplateColumns: columns, minWidth: TIME_COLUMN_PX + day.columns.length * COLUMN_MIN_PX }}
      >
        <div className="sticky left-0 z-20 border-r border-b border-fl-line bg-fl-surface" />
        {day.columns.map((column) => (
          <ColumnHeader key={column.staff.id} column={column} />
        ))}

        <TimeColumn rows={day.rows} height={height} nowTop={nowTop} now={now} />
        {day.columns.map((column) => (
          <div key={column.staff.id} className="relative border-l border-fl-line first-of-type:border-l-0" style={{ height }}>
            <HourLines />
            <Shade rows={day.rows} shift={column.shift} />
            {nowTop !== null && (
              <div aria-hidden="true" className="absolute inset-x-0 z-10 h-0.5 bg-fl-danger" style={{ top: nowTop - 1 }} />
            )}
            {column.appointments.map((a) => (
              <Block
                key={a.id}
                a={a}
                rows={day.rows}
                date={day.date}
                colour={column.staff.colour}
                staffName={staffNames.get(a.staffId) ?? column.staff.name}
                now={now}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function ColumnHeader({ column }: { column: CalendarColumn }) {
  const tone = staffColour(column.staff.colour);
  return (
    <div className="border-b border-l border-fl-line px-3 py-2.5 first-of-type:border-l-0">
      <p className="flex items-center gap-2 font-bold">
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: tone.solid }} />
        <span className="truncate">{column.staff.name}</span>
      </p>
      <p className="mt-0.5 text-[12px] text-fl-muted">
        {column.shift ? `${formatClock(column.shift.starts)} to ${formatClock(column.shift.ends)}` : "Off today"}
      </p>
    </div>
  );
}

/** "9 AM", "12 PM". */
function hourLabel(minutes: number): string {
  return formatClock(minutes).replace(":00", "");
}

function TimeColumn({ rows, height, nowTop, now }: { rows: Span; height: number; nowTop: number | null; now: Date }) {
  const hours: number[] = [];
  for (let m = Math.ceil(rows.starts / 60) * 60; m < rows.ends; m += 60) hours.push(m);
  return (
    <div className="sticky left-0 z-20 border-r border-fl-line bg-fl-surface" style={{ height }}>
      {hours.map((m) => (
        <span
          key={m}
          className="absolute right-2 text-[11px] font-semibold text-fl-muted tabular-nums"
          style={{ top: ((m - rows.starts) / 15) * QUARTER_PX + 3 }}
        >
          {hourLabel(m)}
        </span>
      ))}
      {nowTop !== null && (
        <span
          className="absolute right-1 left-1 z-10 rounded bg-fl-danger px-1 py-px text-center text-[10px] font-bold text-white tabular-nums"
          style={{ top: nowTop - 8 }}
        >
          <span className="sr-only">{`Now, ${formatTime(now)}`}</span>
          <span aria-hidden="true">{formatTime(now)}</span>
        </span>
      )}
    </div>
  );
}

/** Hour lines, and fainter half-hour lines. */
function HourLines() {
  const hour = QUARTER_PX * 4;
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0"
      style={{
        backgroundImage: `repeating-linear-gradient(to bottom, var(--color-fl-line) 0 1px, transparent 1px ${hour}px), repeating-linear-gradient(to bottom, transparent 0 ${hour / 2}px, rgb(213 221 216 / 0.5) ${hour / 2}px ${hour / 2 + 1}px, transparent ${hour / 2 + 1}px ${hour}px)`,
      }}
    />
  );
}

const HATCH = "repeating-linear-gradient(135deg, rgb(19 32 26 / 0.06) 0 5px, transparent 5px 11px)";

/** Shades the time outside the stylist's hours (all of it on a day off). */
function Shade({ rows, shift }: { rows: Span; shift: Span | null }) {
  const px = (minutes: number) => ((minutes - rows.starts) / 15) * QUARTER_PX;
  const spans = shift
    ? [
        { top: 0, height: Math.max(0, px(shift.starts)) },
        { top: px(shift.ends), height: Math.max(0, px(rows.ends) - px(shift.ends)) },
      ]
    : [{ top: 0, height: px(rows.ends) }];
  return (
    <>
      {spans
        .filter((s) => s.height > 0)
        .map((s) => (
          <div
            key={s.top}
            aria-hidden="true"
            className="absolute inset-x-0 bg-fl-page/70"
            style={{ top: s.top, height: s.height, backgroundImage: HATCH }}
          />
        ))}
    </>
  );
}

function Block({
  a,
  rows,
  date,
  colour,
  staffName,
  now,
}: {
  a: CalendarAppointment;
  rows: Span;
  date: string;
  colour: string;
  staffName: string;
  now: Date;
}) {
  const tone = staffColour(colour);
  const { top, height } = blockPosition(rows, a.startsAt, a.endsAt, date);
  const status = statusOf(a, now);
  const marked = status === "done" || status === "no_show";
  const short = height <= 2;
  return (
    <Link
      href={appointmentHref(a.ref)}
      aria-label={blockName(a, staffName, now)}
      className={`absolute right-1 left-1 z-[5] overflow-hidden rounded-md px-2 text-fl-ink hover:z-30 hover:shadow-[0_4px_12px_rgb(19_32_26/0.18)] ${
        short ? "flex items-center gap-2 py-0" : "py-1"
      } ${status === "not_marked" ? "outline-1 -outline-offset-1 outline-fl-muted outline-dashed" : ""}`}
      style={{
        top: top * QUARTER_PX + 1,
        height: height * QUARTER_PX - 2,
        background: marked ? "#f4f6f5" : tone.tint,
        borderLeft: `3px solid ${tone.solid}`,
      }}
    >
      {short ? (
        <span className="flex min-w-0 items-center gap-1 text-[12px] leading-none">
          {status !== "booked" && <StatusIcon status={status} />}
          <span className="truncate">
            <span className="font-semibold tabular-nums">{formatTime(a.startsAt)}</span> {a.customerName}
          </span>
        </span>
      ) : (
        <>
          <span className="flex items-center justify-between gap-2 text-[11px] leading-snug font-semibold">
            <span className="truncate tabular-nums text-fl-muted">{formatTimeRange(a.startsAt, a.endsAt)}</span>
            {status !== "booked" && <StatusLabel status={status} className="shrink-0" />}
          </span>
          <span className="block truncate text-[13px] leading-tight font-bold">{a.customerName}</span>
          {height >= 4 && <span className="block truncate text-[12px] leading-tight">{a.serviceName}</span>}
        </>
      )}
    </Link>
  );
}
