// @vitest-environment node
import { describe, expect, it } from "vitest";
import { emailDetails, emailSubject } from "@/features/booking/emails/details";

const APPOINTMENT = {
  customerName: "  Ada   Ashby ",
  serviceName: "Cut and finish",
  staffName: "Maya Okafor",
  startsAt: new Date("2026-12-15T19:30:00Z"),
  endsAt: new Date("2026-12-15T20:30:00Z"),
  priceCents: 6800,
  ref: "K7QM4X",
};

describe("an email's frozen details", () => {
  it("greets by first name and keeps the booking as it was", () => {
    expect(emailDetails(APPOINTMENT)).toEqual({
      firstName: "Ada",
      service: "Cut and finish",
      stylist: "Maya Okafor",
      startsAt: "2026-12-15T19:30:00.000Z",
      endsAt: "2026-12-15T20:30:00.000Z",
      priceCents: 6800,
      ref: "K7QM4X",
    });
  });

  it("keeps the old time of a changed booking and who cancelled a cancelled one", () => {
    const previous = { startsAt: new Date("2026-12-14T15:00:00Z"), endsAt: new Date("2026-12-14T16:00:00Z") };
    expect(emailDetails(APPOINTMENT, { previous }).previous).toEqual({
      startsAt: "2026-12-14T15:00:00.000Z",
      endsAt: "2026-12-14T16:00:00.000Z",
    });
    expect(emailDetails(APPOINTMENT, { by: "studio" }).by).toBe("studio");
  });

  it("has a subject for each kind", () => {
    expect(emailSubject("confirmed")).toBe("Your Fernlow booking is confirmed");
    expect(emailSubject("changed")).toBe("Your Fernlow booking has changed");
    expect(emailSubject("cancelled")).toBe("Your Fernlow booking is cancelled");
  });
});
