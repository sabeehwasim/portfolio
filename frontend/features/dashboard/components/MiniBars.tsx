import { niceCeiling } from "../charts/scale";
import type { WeekSales } from "../metrics";

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
/** Bar area height, one bar's width, and the distance from one day to the next, in the SVG's own units. */
const HEIGHT = 68;
const BAR = 6;
const STEP = 17;

/**
 * Sales by day from Monday to Sunday: this week's dark bar beside the same day of last week in grey. Days
 * still to come have only the grey bar. Shrinks with its card.
 */
export function MiniBars({ days }: { days: WeekSales["days"] }) {
  // The same scale as the Reports chart: the top is a round number at or above the busiest day.
  const top = niceCeiling(Math.max(0, ...days.flatMap((day) => [day.cents ?? 0, day.ghostCents])));
  const height = (cents: number) => (HEIGHT * cents) / top;
  return (
    <svg
      viewBox="0 0 119 86"
      role="img"
      aria-label="Sales each day this week, beside last week's in grey"
      className="h-auto w-full max-w-[119px]"
    >
      {days.map((day, i) => {
        const x = 1 + i * STEP;
        return (
          <g key={day.date}>
            <rect
              x={x}
              y={HEIGHT - height(day.ghostCents)}
              width={BAR}
              height={height(day.ghostCents)}
              rx={1.5}
              className="fill-[#d3d9e0]"
            />
            {day.cents !== null && (
              <rect
                x={x + BAR + 1}
                y={HEIGHT - height(day.cents)}
                width={BAR}
                height={height(day.cents)}
                rx={1.5}
                className="fill-dw-ink"
              />
            )}
            <text x={x + BAR + 0.5} y={84} textAnchor="middle" className="fill-dw-muted text-[11px]">
              {LETTERS[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
