import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookingCard } from "@/features/booking/components/BookingCard";
import { FeedbackProvider } from "@/features/booking/components/Feedback";
import { LOCKED } from "@/features/booking/mutations";
import type { AppointmentView } from "@/features/booking/queries/appointments";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/features/booking/actions", () => ({ cancelBookingAction: vi.fn() }));

const BOOKING: AppointmentView = {
  id: 1,
  ref: "K7QM4X",
  serviceId: 1,
  staffId: 1,
  startsAt: new Date("2026-12-16T19:30:00Z"),
  endsAt: new Date("2026-12-16T20:30:00Z"),
  status: "booked",
  priceCents: 6800,
  serviceName: "Cut and finish",
  customerName: "Ada Ashby",
  customerEmail: "ada@example.com",
  customerPhone: null,
  note: null,
  bookedAt: new Date("2026-12-10T12:00:00Z"),
  changedAt: null,
  changedBy: null,
  cancelledAt: null,
  cancelledBy: null,
  staffName: "Maya Okafor",
  staffColour: "fern",
  durationMinutes: 60,
};

const card = (lock: string | null, booking = BOOKING) =>
  render(
    <FeedbackProvider>
      <BookingCard booking={booking} lock={lock} email={{ id: 3, kind: "confirmed" }} />
    </FeedbackProvider>,
  );

describe("a booking's card", () => {
  it("shows the booking with ways to change or cancel it", () => {
    card(null);
    expect(screen.getByText("Cut and finish")).toBeInTheDocument();
    expect(screen.getByText("Wednesday, December 16")).toBeInTheDocument();
    expect(screen.getByText("2:30 to 3:30 PM")).toBeInTheDocument();
    expect(screen.getByText("K7QM4X")).toBeInTheDocument();
    expect(screen.getByText("$68")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Change time" })).toHaveAttribute("href", "/booking/demo/bookings/K7QM4X/change");
    expect(screen.getByRole("button", { name: "Cancel booking" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add to calendar" })).toHaveAttribute(
      "href",
      "/booking/demo/bookings/K7QM4X/calendar.ics",
    );
    expect(screen.getByRole("link", { name: "View the confirmation email" })).toHaveAttribute("href", "/booking/demo/emails/3");
  });

  it("says why it can't be changed instead of offering the buttons", () => {
    card(LOCKED.notice);
    expect(screen.getByText(LOCKED.notice)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Change time" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
  });

  it("offers to book a cancelled booking's service again", () => {
    card(LOCKED.cancelled, { ...BOOKING, status: "cancelled", cancelledAt: new Date("2026-12-11T12:00:00Z"), cancelledBy: "customer" });
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book again" })).toHaveAttribute("href", "/booking/demo?service=1");
    expect(screen.queryByRole("link", { name: "Change time" })).not.toBeInTheDocument();
  });
});
