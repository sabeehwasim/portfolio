import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppointmentPanel } from "@/features/booking/components/AppointmentPanel";
import { FeedbackProvider } from "@/features/booking/components/Feedback";
import type { AppointmentView } from "@/features/booking/queries/appointments";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/features/booking/actions", () => ({ cancelAppointmentAction: vi.fn(), markAppointmentAction: vi.fn() }));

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
  changedAt: new Date("2026-12-12T17:00:00Z"),
  changedBy: "studio",
  cancelledAt: null,
  cancelledBy: null,
  staffName: "Maya Okafor",
  staffColour: "fern",
  durationMinutes: 60,
};
const BEFORE = new Date("2026-12-16T15:00:00Z");
const DURING = new Date("2026-12-16T19:45:00Z");

const panel = (a: AppointmentView, now: Date, moved = false) =>
  render(
    <FeedbackProvider>
      <AppointmentPanel a={a} now={now} email={{ id: 4, kind: "changed" }} moved={moved} />
    </FeedbackProvider>,
  );

describe("the appointment page", () => {
  it("offers Move and Cancel before the start, with the customer's details and history", () => {
    panel(A, BEFORE);
    expect(screen.getByRole("heading", { level: 1, name: "Ada Ashby" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Move" })).toHaveAttribute("href", "/booking/demo/calendar/K7QM4X/move");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark done" })).not.toBeInTheDocument();
    expect(screen.getByText("Not given")).toBeInTheDocument();
    const history = within(screen.getByRole("region", { name: "History" }));
    expect(history.getByText("Booked Thu, Dec 10 at 12:00 PM")).toBeInTheDocument();
    expect(history.getByText("Changed by the studio Sat, Dec 12 at 12:00 PM")).toBeInTheDocument();
    expect(history.getByRole("link", { name: "See the latest email" })).toHaveAttribute(
      "href",
      "/booking/demo/emails/4",
    );
    expect(screen.getByRole("link", { name: "Back to the calendar" })).toHaveAttribute(
      "href",
      "/booking/demo/calendar?date=2026-12-16",
    );
  });

  it("asks to mark it once it has started, and offers Undo once marked", () => {
    const { unmount } = panel(A, DURING);
    expect(screen.getByRole("button", { name: "Mark done" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark no-show" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Move" })).not.toBeInTheDocument();
    unmount();
    panel({ ...A, status: "no_show" }, DURING);
    expect(screen.getByText("Marked as a no-show.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
  });

  it("says the appointment moved after a move, and not after it is cancelled", () => {
    const { unmount } = panel(A, BEFORE, true);
    expect(screen.getByRole("status")).toHaveTextContent("Appointment moved. The customer was sent an email.");
    unmount();
    panel({ ...A, status: "cancelled", cancelledAt: BEFORE, cancelledBy: "studio" }, BEFORE, true);
    expect(screen.queryByText(/Appointment moved/)).not.toBeInTheDocument();
  });

  it("is read-only once cancelled", () => {
    panel({ ...A, status: "cancelled", cancelledAt: new Date("2026-12-14T17:00:00Z"), cancelledBy: "customer" }, BEFORE);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByRole("link", { name: "Move" })).not.toBeInTheDocument();
    expect(screen.getByText("Cancelled by the customer Mon, Dec 14 at 12:00 PM")).toBeInTheDocument();
  });
});
