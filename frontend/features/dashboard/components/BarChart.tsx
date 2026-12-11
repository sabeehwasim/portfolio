import { niceCeiling, ticks } from "../charts/scale";
import { formatDollars, formatMoney } from "../copy";
import type { ReportData } from "../metrics";
import { formatMonthDay, formatShortDay, formatWeekdayDay } from "../time";

type Day = ReportData["byDay"][number];

/** In the drawing's own units: each day is STEP across, and bars rise from 0 to TALL at the scale's top. */
const STEP = 10;
const TALL = 100;
/** A bar's width and the gap inside a day's pair. Thirty days need a bigger share of each day to stay visible. */
const BAR = { 7: 2.6, 30: 3.9 } as const;
const PAIR_GAP = { 7: 0.5, 30: 0.3 } as const;
/** The gridline at $0 is a little darker than the others. */
const BASELINE = "stroke-[#b9c1ca]";

/**
 * Revenue per day: each day's dark bar beside the same day one period earlier in grey, over gridlines at $0,
 * halfway and the top of a round-number scale. The drawing stretches to its box, so 30 days fit a phone, while
 * the axis labels are page text beside it and keep their size. Hovering a day shows its numbers; a hidden table
 * gives every number to screen readers.
 */
export function BarChart({ days, byDay }: { days: 7 | 30; byDay: Day[] }) {
  const top = niceCeiling(Math.max(0, ...byDay.flatMap((day) => [day.cents, day.ghostCents])) / 100);
  const rise = (dollars: number) => (TALL * dollars) / top;
  const bar = BAR[days];
  const inset = (STEP - 2 * bar - PAIR_GAP[days]) / 2;
  const width = days * STEP;
  const earlier = `${days} days earlier`;

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div aria-hidden="true" className="relative h-[200px] w-11 shrink-0 text-[11px] text-dw-muted tabular-nums">
          {ticks(top).map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(100 * tick) / top}%` }}>
              {dollarLabel(tick)}
            </span>
          ))}
        </div>
        <svg
          role="img"
          aria-label={`Revenue per day, last ${days} days`}
          viewBox={`0 0 ${width} ${TALL}`}
          preserveAspectRatio="none"
          className="block h-[200px] min-w-0 flex-1 overflow-visible"
        >
          {ticks(top)
            .filter((tick) => tick > 0)
            .map((tick) => (
              <line
                key={tick}
                x1={0}
                x2={width}
                y1={TALL - rise(tick)}
                y2={TALL - rise(tick)}
                vectorEffect="non-scaling-stroke"
                className="stroke-dw-line"
              />
            ))}
          {byDay.map((day, i) => {
            const x = i * STEP + inset;
            const ghost = rise(day.ghostCents / 100);
            const current = rise(day.cents / 100);
            return (
              <g key={day.date}>
                <rect x={x} y={TALL - ghost} width={bar} height={ghost} className="fill-[#d3d9e0]" />
                <rect x={x + bar + PAIR_GAP[days]} y={TALL - current} width={bar} height={current} className="fill-dw-ink" />
                {/* The whole day's column, so hovering anywhere over it shows the day's numbers. */}
                <rect x={i * STEP} y={0} width={STEP} height={TALL} fill="transparent">
                  <title>{`${formatShortDay(day.date)}: ${formatMoney(day.cents)} (${earlier}: ${formatMoney(day.ghostCents)})`}</title>
                </rect>
              </g>
            );
          })}
          <line x1={0} x2={width} y1={TALL} y2={TALL} vectorEffect="non-scaling-stroke" className={BASELINE} />
        </svg>
      </div>
      <div aria-hidden="true" className="relative mt-2 ml-[3.25rem] h-4 text-[11px] text-dw-muted">
        {byDay.map((day, i) => {
          if (days === 30 && (days - 1 - i) % 7 !== 0) return null;
          // Thirty days' columns are narrow: the last label ends at the edge instead of running past it.
          const last = days === 30 && i === days - 1;
          return (
            <span
              key={day.date}
              className={`absolute top-0 whitespace-nowrap ${last ? "-translate-x-full" : "-translate-x-1/2"}`}
              style={{ left: last ? "100%" : `${((i + 0.5) * 100) / days}%` }}
            >
              {days === 30 ? (
                formatMonthDay(day.date)
              ) : (
                <>
                  <span className="sm:hidden">{Number(day.date.slice(8, 10))}</span>
                  <span className="hidden sm:inline">{formatWeekdayDay(day.date)}</span>
                </>
              )}
            </span>
          );
        })}
      </div>
      {/* Hidden by a box around it: a table grows to fit its rows whatever height it is given, so hiding the
          table itself would still stretch the page below the chart. */}
      <div className="sr-only">
        <table>
          <caption>Revenue per day</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Revenue</th>
              <th scope="col">{earlier}</th>
            </tr>
          </thead>
          <tbody>
            {byDay.map((day) => (
              <tr key={day.date}>
                <th scope="row">{formatShortDay(day.date)}</th>
                <td>{formatMoney(day.cents)}</td>
                <td>{formatMoney(day.ghostCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** "$1,500" on a whole-dollar tick; "$0.50" when an almost empty chart puts a tick between dollars. */
function dollarLabel(dollars: number): string {
  return Number.isInteger(dollars) ? formatDollars(dollars * 100) : formatMoney(dollars * 100);
}
