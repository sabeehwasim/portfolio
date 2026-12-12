import { formatDuration, riseAt } from "../forecast";

// The plot runs from the feed (x = 0) to 1.4 times the time to peak, and from the band (1×) up to 2.6×.
const LEFT = 34;
const RIGHT = 306;
const TOP = 18;
const BOTTOM = 146;
const SPAN = 1.4;
const MOST = 2.6;

const px = (x: number) => LEFT + (x / SPAN) * (RIGHT - LEFT);
const py = (rise: number) => BOTTOM - ((rise - 1) / (MOST - 1)) * (BOTTOM - TOP);

function path(from: number, to: number, peakRise: number): string {
  const steps = 48;
  const points = Array.from({ length: steps + 1 }, (_, n) => from + ((to - from) * n) / steps);
  return points.map((x, n) => `${n === 0 ? "M" : "L"}${px(x).toFixed(1)} ${py(riseAt(x, peakRise)).toFixed(1)}`).join(" ");
}

/**
 * The rise so far as a solid line, up to `progress` (time ÷ time to peak, at most 1). Once the peak is reached, the
 * fall that follows is sketched dashed, and the peak is marked with its time.
 */
export function RiseCurve({ peakHours, peakRise, progress }: { peakHours: number; peakRise: number; progress: number }) {
  const peaked = progress >= 1;
  return (
    <svg
      viewBox="0 0 320 172"
      role="img"
      aria-label={`Rise curve: the starter peaks at ${peakRise.toFixed(1)}× after about ${formatDuration(peakHours)}.`}
      className="h-auto w-full overflow-visible text-[11px]"
    >
      <line x1={LEFT} x2={RIGHT} y1={py(1)} y2={py(1)} className="stroke-lv-rye/30" strokeDasharray="3 4" />
      <line x1={LEFT} x2={RIGHT} y1={py(2)} y2={py(2)} className="stroke-lv-rye/12" />
      <text x={LEFT - 8} y={py(1) + 4} textAnchor="end" className="fill-lv-rye/70">
        1×
      </text>
      <text x={LEFT - 8} y={py(2) + 4} textAnchor="end" className="fill-lv-rye/70">
        2×
      </text>
      <text x={LEFT} y={BOTTOM + 20} className="fill-lv-rye/70">
        Fed
      </text>
      {progress > 0 && (
        <path d={path(0, Math.min(progress, 1), peakRise)} className="fill-none stroke-lv-rye" strokeWidth="3" strokeLinecap="round" />
      )}
      {peaked && (
        <>
          <path d={path(1, SPAN, peakRise)} className="fill-none stroke-lv-rye/45" strokeWidth="2.5" strokeDasharray="5 5" />
          <line x1={px(1)} x2={px(1)} y1={py(peakRise)} y2={BOTTOM + 6} className="stroke-lv-rye/25" />
          <circle cx={px(1)} cy={py(peakRise)} r="6" className="fill-lv-peak stroke-lv-rye" strokeWidth="2" />
          <text x={px(1)} y={py(peakRise) - 12} textAnchor="middle" className="fill-lv-rye font-semibold">
            Peak
          </text>
          <text x={px(1)} y={BOTTOM + 20} textAnchor="middle" className="fill-lv-rye/80">
            {formatDuration(peakHours)}
          </text>
        </>
      )}
    </svg>
  );
}
