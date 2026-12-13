/**
 * Fernlow's clock. The studio runs on New York time: "today", every date and every time on screen use it, whatever
 * the server's or the visitor's time zone. Dates are `YYYY-MM-DD` strings; times of day are minutes after the
 * studio's midnight; weekdays run 0 (Monday) to 6 (Sunday).
 */

import { zonedClock } from "@/lib/zoned-clock";

export const STUDIO_TIME_ZONE = "America/New_York";

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const QUARTER_MS = 15 * MINUTE_MS;

const clock = zonedClock(STUDIO_TIME_ZONE);

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const longDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
const shortDay = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const clockParts = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });

function dateMs(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function studioDate(instant: Date): string {
  return clock.dateOf(instant);
}

/** How many minutes after the studio's midnight `instant` falls, by the studio's clocks. */
export function studioMinutes(instant: Date): number {
  const wall = clock.wallClockMs(instant);
  return Math.floor((wall - dateMs(new Date(wall).toISOString().slice(0, 10))) / MINUTE_MS);
}

/** The instant the studio's clocks read `minutes` after midnight on `date`. */
export function atStudioTime(date: string, minutes: number): Date {
  return clock.at(date, minutes * MINUTE_MS);
}

export function addDays(date: string, days: number): string {
  return new Date(dateMs(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((dateMs(to) - dateMs(from)) / DAY_MS);
}

export function weekdayOf(date: string): Weekday {
  return ((new Date(dateMs(date)).getUTCDay() + 6) % 7) as Weekday;
}

export function weekdayName(weekday: number): string {
  return WEEKDAY_NAMES[weekday];
}

/** The next quarter hour on or after `instant`. New York's offset is whole hours, so UTC quarters are its quarters. */
export function roundUpToQuarter(instant: Date): Date {
  return new Date(Math.ceil(instant.getTime() / QUARTER_MS) * QUARTER_MS);
}

/** "Tuesday, December 15". */
export function formatLongDate(date: string): string {
  return longDate.format(dateMs(date));
}

/** "Tue, Dec 15". */
export function formatShortDay(date: string): string {
  return shortDay.format(dateMs(date));
}

/** "9:00 AM": a time of day given in minutes after midnight. Intl's narrow space before AM/PM becomes a plain one. */
export function formatClock(minutes: number): string {
  return clockParts.format(minutes * MINUTE_MS).replace(/\s/g, " ");
}

/** "2:30 PM": when `instant` happens by the studio's clocks. */
export function formatTime(instant: Date): string {
  return formatClock(studioMinutes(instant));
}

/** "2:30 to 3:30 PM", or "11:30 AM to 12:30 PM" when the two ends fall either side of noon. */
export function formatTimeRange(start: Date, end: Date): string {
  const from = formatTime(start);
  const to = formatTime(end);
  const fromHalf = from.slice(-2);
  return fromHalf === to.slice(-2) ? `${from.slice(0, -3)} to ${to}` : `${from} to ${to}`;
}

/** "45 min", "1 hr", "2 hr 30 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}
