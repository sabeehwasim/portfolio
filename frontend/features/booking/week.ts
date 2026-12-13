import type { Span } from "./slots";
import { formatClock } from "./time";

const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const sameSpan = (a: Span | null, b: Span | null) => a !== null && b !== null && a.starts === b.starts && a.ends === b.ends;

/**
 * A week of hours in short, Monday first: runs of days with the same hours, "Tue to Sat, 9:00 AM to 5:00 PM", pairs
 * as "Thu and Fri", runs joined with "; ".
 */
export function weekSummary(hours: (Span | null)[]): string {
  const runs: { from: number; to: number; span: Span }[] = [];
  hours.forEach((span, day) => {
    if (!span) return;
    const last = runs.at(-1);
    if (last && last.to === day - 1 && sameSpan(last.span, span)) last.to = day;
    else runs.push({ from: day, to: day, span });
  });
  if (runs.length === 0) return "No working days";
  return runs
    .map(({ from, to, span }) => {
      const days =
        from === to
          ? SHORT_DAYS[from]
          : `${SHORT_DAYS[from]} ${to === from + 1 ? "and" : "to"} ${SHORT_DAYS[to]}`;
      return `${days}, ${formatClock(span.starts)} to ${formatClock(span.ends)}`;
    })
    .join("; ");
}
