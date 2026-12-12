import { dueStatus } from "./board";

// Dates are calendar days, so they're formatted in UTC: no time zone can move a due date to the day before.
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const WEEKDAY_DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function calendarDay(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Today as `YYYY-MM-DD` on the visitor's own clock, the day their board counts from. */
export function localToday(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A card's due date in words: "Overdue · 11 Dec", "Due today" or "Due Mon 14 Dec". */
export function dueText(due: string, today: string): string {
  const status = dueStatus(due, today);
  if (status === "overdue") return `Overdue · ${DAY_MONTH.format(calendarDay(due))}`;
  if (status === "today") return "Due today";
  return `Due ${WEEKDAY_DAY_MONTH.format(calendarDay(due))}`;
}
