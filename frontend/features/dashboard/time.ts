/**
 * Dotwell's calendar. The store runs on New York time: "today", "this week" (Monday first) and every date
 * on screen use it, whatever the server's or the visitor's time zone. Dates are `YYYY-MM-DD` strings.
 */

import { zonedClock } from "@/lib/zoned-clock";

export const STORE_TIME_ZONE = "America/New_York";

const DAY_MS = 86_400_000;

const clock = zonedClock(STORE_TIME_ZONE);
const wallClockMs = clock.wallClockMs;

const longDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
const shortDay = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const dateMonthDay = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const shortWeekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short" });
const monthDay = new Intl.DateTimeFormat("en-US", { timeZone: STORE_TIME_ZONE, month: "short", day: "numeric" });
const clockTime = new Intl.DateTimeFormat("en-US", { timeZone: STORE_TIME_ZONE, hour: "numeric", minute: "2-digit" });

function dateMs(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The instant at which New York's clocks read `msIntoDay` past midnight on `date`. */
export function atStoreTime(date: string, msIntoDay: number): Date {
  return clock.at(date, msIntoDay);
}

export function storeDate(instant: Date): string {
  return clock.dateOf(instant);
}

/** "2026-12-08 22:10": New York's clocks at `instant`, to the minute, for files. */
export function storeDateTime(instant: Date): string {
  return new Date(wallClockMs(instant)).toISOString().slice(0, 16).replace("T", " ");
}

export function addDays(date: string, days: number): string {
  return isoDate(dateMs(date) + days * DAY_MS);
}

export function daysBetween(from: string, to: string): number {
  return (dateMs(to) - dateMs(from)) / DAY_MS;
}

export function startOfStoreDay(date: string): Date {
  return atStoreTime(date, 0);
}

/** The Monday on or before `date`. */
export function weekStart(date: string): string {
  const dayOfWeek = new Date(dateMs(date)).getUTCDay(); // 0 is Sunday
  return addDays(date, -((dayOfWeek + 6) % 7));
}

/** The same New York wall-clock time, `days` calendar days earlier. */
export function sameTimeDaysAgo(now: Date, days: number): Date {
  const today = storeDate(now);
  return atStoreTime(addDays(today, -days), wallClockMs(now) - dateMs(today));
}

/** "Friday, December 11". */
export function formatLongDate(date: string): string {
  return longDate.format(dateMs(date));
}

/** "Sat, Dec 12". */
export function formatShortDay(date: string): string {
  return shortDay.format(dateMs(date));
}

/** "Dec 5". */
export function formatMonthDay(date: string): string {
  return dateMonthDay.format(dateMs(date));
}

/** "Sat 5", for a chart's axis. (Intl would write "5 Sat".) */
export function formatWeekdayDay(date: string): string {
  return `${shortWeekday.format(dateMs(date))} ${Number(date.slice(8, 10))}`;
}

/** "Today, 2:14 PM", "Yesterday, 9:03 AM" or "Dec 3, 4:40 PM". */
export function formatPlaced(instant: Date, now: Date): string {
  const day = storeDate(instant);
  const today = storeDate(now);
  let label = monthDay.format(instant);
  if (day === today) label = "Today";
  else if (day === addDays(today, -1)) label = "Yesterday";
  return `${label}, ${clockTime.format(instant)}`;
}
