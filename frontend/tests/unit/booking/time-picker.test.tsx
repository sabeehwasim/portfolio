import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TimePicker } from "@/features/booking/components/TimePicker";
import type { DayState, FreeTime } from "@/features/booking/slots";

const DAYS: DayState[] = [
  { date: "2026-12-15", state: "full", free: 0 },
  { date: "2026-12-16", state: "open", free: 3 },
  { date: "2026-12-17", state: "closed", free: 0 },
  { date: "2026-12-18", state: "off", free: 0 },
  { date: "2026-12-19", state: "open", free: 1 },
  { date: "2026-12-20", state: "open", free: 9 },
  { date: "2026-12-21", state: "outside", free: 0 },
];
// 11:45 AM, 12:00 PM and 5:00 PM in New York.
const TIMES: FreeTime[] = ["2026-12-16T16:45:00Z", "2026-12-16T17:00:00Z", "2026-12-16T22:00:00Z"].map((iso) => ({
  startsAt: new Date(iso),
  staffIds: [1],
}));

const picker = (props: Partial<Parameters<typeof TimePicker>[0]> = {}) =>
  render(
    <TimePicker
      days={DAYS}
      date="2026-12-16"
      times={TIMES}
      hrefForDate={(date) => `/booking/demo?date=${date}`}
      hrefForTime={(start) => `/booking/demo?start=${start.toISOString()}`}
      earlierHref={null}
      laterHref="/booking/demo?date=2026-12-22"
      {...props}
    />,
  );

describe("the time picker", () => {
  it("groups times into morning, afternoon and evening", () => {
    picker();
    const group = (name: string) => screen.getByRole("group", { name });
    expect(within(group("Morning")).getByRole("link", { name: "11:45 AM" })).toHaveAttribute(
      "href",
      "/booking/demo?start=2026-12-16T16:45:00.000Z",
    );
    expect(within(group("Afternoon")).getByRole("link", { name: "12:00 PM" })).toBeInTheDocument();
    expect(within(group("Evening")).getByRole("link", { name: "5:00 PM" })).toBeInTheDocument();
  });

  it("marks the chosen day, and shows days without times as words that can't be chosen", () => {
    picker();
    const days = screen.getByRole("list", { name: "Days" });
    expect(within(days).getByRole("link", { name: /Wednesday, December 16.*3 free times/ })).toHaveAttribute(
      "aria-current",
      "date",
    );
    expect(within(days).getByRole("link", { name: /Saturday, December 19.*1 free time$/ })).not.toHaveAttribute(
      "aria-current",
    );
    for (const word of ["Full", "Closed", "Off"]) expect(within(days).getByText(word)).toBeInTheDocument();
    expect(within(days).getAllByRole("link")).toHaveLength(3);
  });

  it("moves a week at a time, and says when a week has no free times", () => {
    picker({ days: DAYS.map((d) => ({ ...d, state: "full", free: 0 })), times: [] });
    expect(screen.queryByRole("link", { name: "Earlier" })).not.toBeInTheDocument();
    expect(screen.getByText("No free times this week.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show the next week" })).toHaveAttribute("href", "/booking/demo?date=2026-12-22");
    expect(screen.getByRole("link", { name: "Later" })).toHaveAttribute("href", "/booking/demo?date=2026-12-22");
  });
});
