import { and, asc, eq, gte, isNull, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appointments, closures } from "@/db/schema";
import type { AppointmentStatus } from "@/db/schema/booking";
import { type Span, workingSpan } from "../slots";
import { addDays, atStudioTime, studioDate, studioMinutes, weekdayOf } from "../time";
import { loadSchedule } from "./schedule";
import { listStaff } from "./services";

export type CalendarAppointment = {
  id: number;
  ref: string;
  staffId: number;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  customerName: string;
  serviceName: string;
};

export type CalendarColumn = {
  staff: { id: number; name: string; colour: string };
  /** Where they can be booked that day; null when they're off but still have appointments. */
  shift: Span | null;
  /** Not cancelled, earliest first. */
  appointments: CalendarAppointment[];
};

export type CalendarDay = {
  date: string;
  /** The studio's closure that day, or a weekday it doesn't open (reason ""). */
  closed: { reason: string } | null;
  columns: CalendarColumn[];
  /** Active stylists off that day with nothing booked (empty on a closed day). */
  offToday: string[];
  cancelled: (CalendarAppointment & { staffName: string })[];
  /** The grid's rows: the studio's hours, widened to whole hours around every appointment. */
  rows: Span;
};

const HOUR = 60;
const DAY_MINUTES = 24 * HOUR;
const FALLBACK_ROWS: Span = { starts: 9 * HOUR, ends: 17 * HOUR };

const dayRange = (from: string, to: string) => [atStudioTime(from, 0), atStudioTime(addDays(to, 1), 0)] as const;

/** One day of the staff calendar: who works, their appointments, and what's cancelled. */
export async function calendarDay(db: Db, sandboxId: string, date: string): Promise<CalendarDay> {
  const [start, end] = dayRange(date, date);
  const [schedule, members, rows, studioClosure] = await Promise.all([
    loadSchedule(db, sandboxId, date, date),
    listStaff(db, sandboxId),
    db
      .select({
        id: appointments.id,
        ref: appointments.ref,
        staffId: appointments.staffId,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        status: appointments.status,
        customerName: appointments.customerName,
        serviceName: appointments.serviceName,
      })
      .from(appointments)
      .where(and(eq(appointments.sandboxId, sandboxId), gte(appointments.startsAt, start), lt(appointments.startsAt, end)))
      .orderBy(asc(appointments.startsAt), asc(appointments.id)),
    db
      .select({ reason: closures.reason })
      .from(closures)
      .where(and(eq(closures.sandboxId, sandboxId), eq(closures.date, date), isNull(closures.staffId)))
      .limit(1),
  ]);

  const open = schedule.openingHours[weekdayOf(date)];
  const closed = studioClosure.length > 0 ? { reason: studioClosure[0].reason } : open ? null : { reason: "" };
  const live = rows.filter((a) => a.status !== "cancelled");
  const columns: CalendarColumn[] = [];
  const offToday: string[] = [];
  for (const member of members) {
    const mine = live.filter((a) => a.staffId === member.id);
    const shift = closed || !member.active ? null : workingSpan(schedule, member.id, date);
    if (shift || mine.length > 0) {
      columns.push({ staff: { id: member.id, name: member.name, colour: member.colour }, shift, appointments: mine });
    } else if (member.active && !closed) {
      offToday.push(member.name);
    }
  }
  const names = new Map(members.map((m) => [m.id, m.name]));
  const cancelled = rows
    .filter((a) => a.status === "cancelled")
    .map((a) => ({ ...a, staffName: names.get(a.staffId) ?? "" }));

  const endMinutes = (instant: Date) => (studioDate(instant) === date ? studioMinutes(instant) : DAY_MINUTES);
  const marks = [
    ...(open ? [open.starts, open.ends] : []),
    ...live.flatMap((a) => [studioMinutes(a.startsAt), endMinutes(a.endsAt)]),
  ];
  const span =
    marks.length > 0
      ? {
          starts: Math.floor(Math.min(...marks) / HOUR) * HOUR,
          ends: Math.min(DAY_MINUTES, Math.ceil(Math.max(...marks) / HOUR) * HOUR),
        }
      : FALLBACK_ROWS;
  return { date, closed, columns, offToday, cancelled, rows: span };
}

/** Each date's number of appointments that aren't cancelled, for the calendar's day strip. */
export async function weekCounts(
  db: Db,
  sandboxId: string,
  dates: string[],
): Promise<{ date: string; count: number }[]> {
  if (dates.length === 0) return [];
  const sorted = [...dates].sort();
  const [start, end] = dayRange(sorted[0], sorted[sorted.length - 1]);
  const rows = await db
    .select({ startsAt: appointments.startsAt, status: appointments.status })
    .from(appointments)
    .where(and(eq(appointments.sandboxId, sandboxId), gte(appointments.startsAt, start), lt(appointments.startsAt, end)));
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.status === "cancelled") continue;
    const date = studioDate(row.startsAt);
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  return dates.map((date) => ({ date, count: counts.get(date) ?? 0 }));
}
