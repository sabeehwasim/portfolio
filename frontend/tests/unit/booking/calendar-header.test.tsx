import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CalendarHeader } from "@/features/booking/components/CalendarHeader";
import { DayStrip } from "@/features/booking/components/DayStrip";

describe("the calendar's day controls", () => {
  it("steps a day at a time, and stops at 60 days either side of today", () => {
    render(<CalendarHeader date="2027-02-13" today="2026-12-15" />);
    expect(screen.getByRole("heading", { level: 1, name: "Saturday, February 13" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Previous day" })).toHaveAttribute(
      "href",
      "/booking/demo/calendar?date=2027-02-12",
    );
    expect(screen.queryByRole("link", { name: "Next day" })).not.toBeInTheDocument();
    expect(screen.getByText("Next day")).toHaveAttribute("aria-disabled", "true");
    const date = screen.getByLabelText("Go to a date");
    expect(date).toHaveAttribute("min", "2026-10-16");
    expect(date).toHaveAttribute("max", "2027-02-13");
  });

  it("lists the week with each day's count and marks the day shown", () => {
    const counts = ["2026-12-14", "2026-12-15", "2026-12-16"].map((date, i) => ({ date, count: i }));
    render(<DayStrip counts={counts} date="2026-12-16" today="2026-12-15" first="2026-12-15" last="2027-02-13" />);
    const week = within(screen.getByRole("list", { name: "This week" }));
    expect(week.getByRole("link", { name: "Wednesday, December 16, 2 appointments" })).toHaveAttribute(
      "aria-current",
      "date",
    );
    expect(week.getByRole("link", { name: "Tuesday, December 15, 1 appointment" })).not.toHaveAttribute("aria-current");
    expect(week.queryByRole("link", { name: /Monday/ })).not.toBeInTheDocument();
  });
});
