import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmailView } from "@/features/booking/components/EmailView";
import type { EmailView as Email } from "@/features/booking/queries/emails";

const EMAIL: Email = {
  id: 7,
  kind: "confirmed",
  toName: "Ada Ashby",
  toEmail: "ada@example.com",
  subject: "Your Fernlow booking is confirmed",
  sentAt: new Date("2026-12-15T17:00:00Z"),
  fresh: true,
  details: {
    firstName: "Ada",
    service: "Cut and finish",
    stylist: "Maya Okafor",
    startsAt: "2026-12-16T19:30:00.000Z",
    endsAt: "2026-12-16T20:30:00.000Z",
    priceCents: 6800,
    ref: "K7QM4X",
  },
};

describe("an email in Sent emails", () => {
  it("shows who it is from and to, the booking's details, its buttons and the demo note", () => {
    render(<EmailView email={EMAIL} />);
    expect(screen.getByText("Fernlow Hair Studio <bookings@fernlow.example>")).toBeInTheDocument();
    expect(screen.getByText("Ada Ashby <ada@example.com>")).toBeInTheDocument();
    expect(screen.getByText("Hi Ada,")).toBeInTheDocument();
    expect(screen.getByText("Wednesday, December 16, 2:30 to 3:30 PM")).toBeInTheDocument();
    expect(screen.getByText("1 hr")).toBeInTheDocument();
    expect(screen.getByText("$68")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add to calendar" })).toHaveAttribute(
      "href",
      "/booking/demo/bookings/K7QM4X/calendar.ics",
    );
    expect(screen.getByRole("link", { name: "Change or cancel" })).toHaveAttribute("href", "/booking/demo/bookings/K7QM4X");
    expect(screen.getByText("This is a demo email from a made-up studio. It was shown here, not sent.")).toBeInTheDocument();
  });

  it("strikes through the old time beside the new one on a changed booking", () => {
    const previous = { startsAt: "2026-12-15T19:30:00.000Z", endsAt: "2026-12-15T20:30:00.000Z" };
    render(<EmailView email={{ ...EMAIL, kind: "changed", details: { ...EMAIL.details, previous } }} />);
    expect(screen.getByRole("deletion")).toHaveTextContent("Tuesday, December 15, 2:30 to 3:30 PM");
    expect(screen.getByText("Wednesday, December 16, 2:30 to 3:30 PM")).toBeInTheDocument();
  });

  it("apologises when the studio cancelled, and only confirms when the customer did", () => {
    const { unmount } = render(<EmailView email={{ ...EMAIL, kind: "cancelled", details: { ...EMAIL.details, by: "studio" } }} />);
    expect(screen.getByText(/We're sorry/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Change or cancel" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book again" })).toHaveAttribute("href", "/booking/demo");
    unmount();
    render(<EmailView email={{ ...EMAIL, kind: "cancelled", details: { ...EMAIL.details, by: "customer" } }} />);
    expect(screen.queryByText(/sorry/i)).not.toBeInTheDocument();
    expect(screen.getByText("Your booking is cancelled, as you asked.")).toBeInTheDocument();
  });
});
