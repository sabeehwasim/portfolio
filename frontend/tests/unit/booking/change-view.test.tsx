import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Gone, TimeStep } from "@/features/booking/book-flow";
import { ChangeView } from "@/features/booking/components/ChangeView";
import { TAKEN_MESSAGE, UNAVAILABLE_MESSAGE } from "@/features/booking/copy";
import type { AppointmentView } from "@/features/booking/queries/appointments";

vi.mock("@/features/booking/actions", () => ({ changeBookingAction: vi.fn(), moveAppointmentAction: vi.fn() }));

const A: AppointmentView = {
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
  bookedAt: new Date("2026-12-10T17:00:00Z"),
  changedAt: null,
  changedBy: null,
  cancelledAt: null,
  cancelledBy: null,
  staffName: "Maya Okafor",
  staffColour: "fern",
  durationMinutes: 60,
};
const DAYS = ["16", "17", "18", "19", "20", "21", "22"].map((d) => ({ date: `2026-12-${d}`, state: "full" as const, free: 0 }));
const TIME: TimeStep = { days: DAYS, date: "2026-12-16", times: [], earlier: null, later: null };
const MAYA = { id: 1, name: "Maya Okafor", title: "Senior stylist", colour: "fern" as const };

const view = (by: "customer" | "studio", { stylists = [MAYA], gone = null }: { stylists?: (typeof MAYA)[]; gone?: Gone }) =>
  render(
    <ChangeView by={by} booking={A} stylists={stylists} who={1} time={TIME} chosen={null} gone={gone} hrefFor={() => "/x"} />,
  );

describe("changing or moving a booking", () => {
  it("says whether the time asked for was taken meanwhile or can't be had at all", () => {
    view("customer", { gone: "taken" });
    expect(screen.getByRole("alert")).toHaveTextContent(TAKEN_MESSAGE);
    view("studio", { gone: "unavailable" });
    expect(screen.getAllByRole("alert")[1]).toHaveTextContent(UNAVAILABLE_MESSAGE);
  });

  it("explains why there are no times when no stylist does the service any more", () => {
    view("customer", { stylists: [] });
    expect(screen.getByText(/No stylist does Cut and finish at the moment/)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Days" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your booking" })).toBeInTheDocument();
  });

  it("points the studio to the stylists' settings when nobody does the service", () => {
    view("studio", { stylists: [] });
    expect(screen.getByText(/No active stylist does Cut and finish/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the stylists' settings" })).toHaveAttribute(
      "href",
      "/booking/demo/settings/staff",
    );
    expect(screen.queryByRole("list", { name: "Days" })).not.toBeInTheDocument();
  });
});
