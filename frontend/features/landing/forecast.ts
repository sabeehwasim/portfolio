export type Ratio = "1:1:1" | "1:2:2" | "1:5:5";

/** Starter : flour : water, smallest feed first. */
export const RATIOS: Ratio[] = ["1:1:1", "1:2:2", "1:5:5"];
export const TEMPERATURE = { min: 18, max: 30, initial: 22 } as const;

// Hours to the peak at 22 °C, and how high each feed rises: a bigger feed takes longer and climbs a little higher.
const HOURS_AT_22: Record<Ratio, number> = { "1:1:1": 5.5, "1:2:2": 7.5, "1:5:5": 10.5 };
const PEAK_RISE: Record<Ratio, number> = { "1:1:1": 2.1, "1:2:2": 2.3, "1:5:5": 2.5 };

// Numbers and their units are joined with no-break spaces, so "22 °C" never splits across two lines.
const NB = "\u00a0";

/** When a starter peaks and how high: the time halves for every 9 °C warmer. A toy model for a fictional lid. */
export function forecast(tempC: number, ratio: Ratio): { peakHours: number; peakRise: number } {
  return { peakHours: HOURS_AT_22[ratio] * 2 ** ((22 - tempC) / 9), peakRise: PEAK_RISE[ratio] };
}

/**
 * The starter's height, in multiples of where it started, at `x` = time ÷ time to peak: an S-curve up to the peak
 * at x = 1, then a slow fall.
 */
export function riseAt(x: number, peakRise: number): number {
  const shape = x <= 1 ? 3 * x ** 2 - 2 * x ** 3 : 1 - 0.35 * (x - 1) ** 2;
  return 1 + (peakRise - 1) * shape;
}

/** Hours to the nearest ten minutes: "5 h 30 min", or "3 h" on the hour, held together so it never wraps. */
export function formatDuration(hours: number): string {
  const minutes = Math.round(hours * 6) * 10;
  const whole = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${whole}${NB}h` : `${whole}${NB}h${NB}${rest}${NB}min`;
}

const times = (rise: number) => `${rise.toFixed(1)}×`;

export function forecastSentence(tempC: number, ratio: Ratio): string {
  const { peakHours, peakRise } = forecast(tempC, ratio);
  return `At ${tempC}${NB}°C, fed ${ratio}, your starter should peak in about ${formatDuration(peakHours)} at ${times(peakRise)} its height.`;
}

export function peakSentence(tempC: number, ratio: Ratio): string {
  const { peakHours, peakRise } = forecast(tempC, ratio);
  return `Your starter peaked at ${times(peakRise)} after ${formatDuration(peakHours)}. Time to bake.`;
}

export function temperatureText(tempC: number): string {
  return `${tempC}${NB}°C`;
}
