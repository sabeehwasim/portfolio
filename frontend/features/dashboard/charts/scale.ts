/** Where a chart's top may land between one power of ten and the next. */
const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/**
 * The top of a chart's scale: the smallest of 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 or 10 times a power of ten that is at
 * least `value`, so 1234 becomes 1500 and 100 stays 100. Nothing to show (0 or less) gives 1, so a bar's height
 * never divides by zero.
 */
export function niceCeiling(value: number): number {
  if (!(value > 0)) return 1;
  // A logarithm a hair under the truth only lowers the power; the 10 step then still reaches the value.
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of STEPS) {
    // Rounding to 12 digits drops floating-point dust, so 3 × 0.1 is 0.3.
    const nice = Number((step * power).toPrecision(12));
    if (nice >= value) return nice;
  }
  return Number((10 * power).toPrecision(12));
}

/** Gridlines at zero, halfway and the top. */
export function ticks(max: number): number[] {
  return [0, max / 2, max];
}
