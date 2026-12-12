// @vitest-environment node
import { describe, expect, it } from "vitest";
import { RATIOS, TEMPERATURE, forecast, forecastSentence, formatDuration, peakSentence, riseAt } from "@/features/landing/forecast";

// Numbers and their units are joined with no-break spaces, so "22 °C" never splits across lines.
const nb = (text: string) => text.replace(/~/g, "\u00a0");

describe("the rise forecast", () => {
  it("offers three feeding ratios and kitchens from 18 to 30 °C", () => {
    expect(RATIOS).toEqual(["1:1:1", "1:2:2", "1:5:5"]);
    expect(TEMPERATURE).toEqual({ min: 18, max: 30, initial: 22 });
  });

  it("a 1:1:1 feed at 22 °C peaks at 2.1× after five and a half hours", () => {
    expect(forecast(22, "1:1:1")).toEqual({ peakHours: 5.5, peakRise: 2.1 });
  });

  it("warmer kitchens and smaller feeds peak sooner", () => {
    expect(forecast(30, "1:1:1").peakHours).toBeCloseTo(2.9701, 3);
    expect(forecast(18, "1:5:5").peakHours).toBeCloseTo(14.288, 2);
    expect(forecast(18, "1:5:5").peakRise).toBe(2.5);
  });

  it.each([
    [5.5, "5~h~30~min"],
    [2.9701, "3~h"],
    [14.288, "14~h~20~min"],
    [5.67, "5~h~40~min"],
  ])("rounds %f hours to ten minutes and keeps them on one line: %s", (hours, text) => {
    expect(formatDuration(hours)).toBe(nb(text));
  });

  it("rises from the band to the peak, then slowly falls", () => {
    expect(riseAt(0, 2.1)).toBe(1);
    expect(riseAt(1, 2.1)).toBeCloseTo(2.1, 10);
    expect(riseAt(0.5, 2.1)).toBeCloseTo(1.55, 10);
    expect(riseAt(1.4, 2.1)).toBeCloseTo(2.0384, 4);
  });

  it("says the forecast in a sentence", () => {
    expect(forecastSentence(22, "1:1:1")).toBe(
      nb("At 22~°C, fed 1:1:1, your starter should peak in about 5~h~30~min at 2.1× its height."),
    );
    expect(forecastSentence(30, "1:5:5")).toBe(
      nb("At 30~°C, fed 1:5:5, your starter should peak in about 5~h~40~min at 2.5× its height."),
    );
    expect(peakSentence(22, "1:1:1")).toBe(nb("Your starter peaked at 2.1× after 5~h~30~min. Time to bake."));
  });
});
