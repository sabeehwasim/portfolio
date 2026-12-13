import { describe, expect, it } from "vitest";
import { weekSummary } from "@/features/booking/week";

const span = (starts: number, ends: number) => ({ starts: starts * 60, ends: ends * 60 });

describe("a week of hours in short", () => {
  it("joins days in a row that keep the same hours", () => {
    expect(weekSummary([null, span(9, 17), span(9, 17), span(9, 17), span(9, 17), span(9, 17), null])).toBe(
      "Tue to Sat, 9:00 AM to 5:00 PM",
    );
  });

  it("lists each run of days, pairs with 'and'", () => {
    const studio = [span(9, 18), span(9, 18), span(9, 18), span(9, 20), span(9, 20), span(9, 17), span(10, 16)];
    expect(weekSummary(studio)).toBe(
      "Mon to Wed, 9:00 AM to 6:00 PM; Thu and Fri, 9:00 AM to 8:00 PM; Sat, 9:00 AM to 5:00 PM; Sun, 10:00 AM to 4:00 PM",
    );
  });

  it("says when there are no working days", () => {
    expect(weekSummary(Array(7).fill(null))).toBe("No working days");
  });
});
