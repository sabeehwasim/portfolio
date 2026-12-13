import type { AppointmentStatus } from "@/db/schema/booking";
import type { Span } from "./slots";
import { STAFF_DAYS_AHEAD } from "./slots";
import { addDays, studioDate, studioMinutes, weekdayOf } from "./time";

/** How the staff calendar lays out a day: blocks in quarter hours, statuses in words, the date in the address. */

export const QUARTER_MINUTES = 15;
const DAY_MINUTES = 24 * 60;

/** Where a block starts and how tall it is, in quarter hours from the grid's first row, by the studio's clock. */
export function blockPosition(rows: Span, startsAt: Date, endsAt: Date, date: string): { top: number; height: number } {
  const start = studioDate(startsAt) === date ? studioMinutes(startsAt) : 0;
  const end = studioDate(endsAt) === date ? studioMinutes(endsAt) : DAY_MINUTES;
  return {
    top: (start - rows.starts) / QUARTER_MINUTES,
    height: Math.max(1, (end - start) / QUARTER_MINUTES),
  };
}

export type ShownStatus = "booked" | "in_progress" | "not_marked" | "done" | "no_show" | "cancelled";

/** What staff see: a booked appointment is "in progress" until its end and "not marked yet" after it. */
export function statusOf(a: { startsAt: Date; endsAt: Date; status: AppointmentStatus }, now: Date): ShownStatus {
  if (a.status !== "booked") return a.status;
  if (now < a.startsAt) return "booked";
  return now < a.endsAt ? "in_progress" : "not_marked";
}

export const STATUS_WORDS: Record<ShownStatus, string> = {
  booked: "Booked",
  in_progress: "In progress",
  not_marked: "Not marked yet",
  done: "Done",
  no_show: "No-show",
  cancelled: "Cancelled",
};

/** The calendar's date from the address: a real date from 60 days back to 60 ahead, clamped; today otherwise. */
export function calendarDate(value: string | undefined, today: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || addDays(value, 0) !== value) return today;
  const first = addDays(today, -STAFF_DAYS_AHEAD);
  const last = addDays(today, STAFF_DAYS_AHEAD);
  return value < first ? first : value > last ? last : value;
}

/** The Monday-to-Sunday week that holds `date`. */
export function weekOf(date: string): string[] {
  const monday = addDays(date, -weekdayOf(date));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
