import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CalendarGrid } from "@/features/booking/components/CalendarGrid";
import type { CalendarDay } from "@/features/booking/queries/calendar";

const h = (hours: number) => hours * 60;
const appointment = (ref: string, starts: string, ends: string, extra: Partial<CalendarDay["cancelled"][number]> = {}) => ({
  id: Number.parseInt(ref.slice(-2), 36),
  ref,
  staffId: 1,
  startsAt: new Date(starts),
  endsAt: new Date(ends),
  status: "booked" as const,
  customerName: "Ada Ashby",
  serviceName: "Cut and finish",
  ...extra,
});

const DAY: CalendarDay = {
  date: "2026-12-15",
  closed: null,
  columns: [
    {
      staff: { id: 1, name: "Maya Okafor", colour: "fern" },
      shift: { starts: h(9), ends: h(17) },
      appointments: [
        appointment("AAAA22", "2026-12-15T14:00:00Z", "2026-12-15T15:00:00Z", { status: "done" }),
        appointment("BBBB22", "2026-12-15T19:00:00Z", "2026-12-15T20:00:00Z", { customerName: "Bo Brand" }),
      ],
    },
    { staff: { id: 2, name: "Leo Brandt", colour: "blue" }, shift: { starts: h(12), ends: h(18) }, appointments: [] },
  ],
  offToday: ["Sam Ruiz"],
  cancelled: [{ ...appointment("CCCC22", "2026-12-15T16:00:00Z", "2026-12-15T17:00:00Z", { status: "cancelled" }), staffName: "Maya Okafor" }],
  rows: { starts: h(9), ends: h(18) },
};
const NOW = new Date("2026-12-15T17:00:00Z"); // 12:00 PM in New York

describe("the staff calendar grid", () => {
  it("links every appointment, named with its time, service, customer, stylist and status", () => {
    render(<CalendarGrid day={DAY} now={NOW} />);
    const done = screen.getByRole("link", { name: "9:00 to 10:00 AM, Cut and finish, Ada Ashby, with Maya Okafor, Done" });
    expect(done).toHaveAttribute("href", "/booking/demo/calendar/AAAA22");
    expect(screen.getByRole("link", { name: "2:00 to 3:00 PM, Cut and finish, Bo Brand, with Maya Okafor, Booked" })).toBeInTheDocument();
  });

  it("shows status in words as well as colour", () => {
    render(<CalendarGrid day={DAY} now={NOW} />);
    expect(screen.getByText("Done")).toBeInTheDocument();
  });

  it("fits each block's lines to its length: status from 45 minutes, the service from an hour", () => {
    const short = {
      ...DAY,
      columns: [
        {
          ...DAY.columns[0],
          appointments: [
            appointment("DDDD22", "2026-12-15T14:00:00Z", "2026-12-15T14:45:00Z", { status: "no_show" }),
            appointment("EEEE22", "2026-12-15T15:00:00Z", "2026-12-15T16:00:00Z", { status: "done" }),
          ],
        },
      ],
    };
    render(<CalendarGrid day={short} now={NOW} />);
    const three = within(screen.getByRole("link", { name: /^9:00 to 9:45 AM/ }));
    expect(three.getByText("No-show")).toBeInTheDocument();
    expect(three.queryByText("Cut and finish")).not.toBeInTheDocument();
    const four = within(screen.getByRole("link", { name: /^10:00 to 11:00 AM/ }));
    expect(four.getByText("Done")).toBeInTheDocument();
    expect(four.getByText("Cut and finish")).toBeInTheDocument();
  });

  it("lists who is off and what was cancelled, without giving cancelled ones room on the grid", () => {
    render(<CalendarGrid day={DAY} now={NOW} />);
    expect(screen.getByText("Off today: Sam")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Cancelled (1)" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /11:00 AM to 12:00 PM, Cut and finish, Ada Ashby, with Maya Okafor, Cancelled/ })).toBeInTheDocument();
  });

  it("marks the current time only on today", () => {
    const { rerender } = render(<CalendarGrid day={DAY} now={NOW} />);
    expect(screen.getByText("Now, 12:00 PM")).toBeInTheDocument();
    rerender(<CalendarGrid day={{ ...DAY, date: "2026-12-16" }} now={NOW} />);
    expect(screen.queryByText(/^Now,/)).not.toBeInTheDocument();
  });

  it("says a closed day is closed, with its reason", () => {
    render(<CalendarGrid day={{ ...DAY, date: "2026-12-22", closed: { reason: "Staff training" } }} now={NOW} />);
    expect(screen.getByText("The studio is closed on Tue, Dec 22: Staff training")).toBeInTheDocument();
  });

  it("says when a day has no appointments", () => {
    render(<CalendarGrid day={{ ...DAY, columns: DAY.columns.map((c) => ({ ...c, appointments: [] })), cancelled: [] }} now={NOW} />);
    expect(screen.getByText("No appointments on this day")).toBeInTheDocument();
  });
});
