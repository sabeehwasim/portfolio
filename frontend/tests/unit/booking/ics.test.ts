import { describe, expect, it } from "vitest";
import { appointmentIcs, foldLine, icsText } from "@/features/booking/ics";
import type { AppointmentView } from "@/features/booking/queries/appointments";

const NOW = new Date("2027-03-10T15:04:05Z");
// March 14, 2027 is the day New York's clocks go forward: 10:00 AM there is 14:00 UTC, not 15:00.
const APPOINTMENT: AppointmentView = {
  id: 1,
  ref: "K7QM4X",
  serviceId: 1,
  staffId: 1,
  startsAt: new Date("2027-03-14T14:00:00Z"),
  endsAt: new Date("2027-03-14T15:00:00Z"),
  status: "booked",
  priceCents: 6800,
  serviceName: "Cut, colour; finish",
  customerName: "Ada Ashby",
  customerEmail: "ada@example.com",
  customerPhone: null,
  note: null,
  bookedAt: new Date("2027-03-01T12:00:00Z"),
  changedAt: null,
  changedBy: null,
  cancelledAt: null,
  cancelledBy: null,
  staffName: "Maya Okafor",
  staffColour: "fern",
  durationMinutes: 60,
};

const lines = (ics: string) => ics.replace(/\r\n$/, "").split("\r\n");
const unfold = (ics: string) => lines(ics.replace(/\r\n /g, ""));

describe("calendar file", () => {
  it("uses CRLF line ends and the event's fields", () => {
    const ics = appointmentIcs(APPOINTMENT, NOW);
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    const fields = unfold(ics);
    expect(fields[0]).toBe("BEGIN:VCALENDAR");
    expect(fields.at(-1)).toBe("END:VCALENDAR");
    expect(fields).toEqual(
      expect.arrayContaining([
        "VERSION:2.0",
        "METHOD:PUBLISH",
        "UID:K7QM4X@fernlow.example",
        "DTSTAMP:20270310T150405Z",
        "DTSTART:20270314T140000Z",
        "DTEND:20270314T150000Z",
        "SUMMARY:Cut\\, colour\\; finish at Fernlow",
        "LOCATION:Fernlow Hair Studio (demo)",
        "STATUS:CONFIRMED",
      ]),
    );
    expect(fields.find((f) => f.startsWith("DESCRIPTION:"))).toContain("Maya Okafor");
    expect(fields.find((f) => f.startsWith("DESCRIPTION:"))).toContain("K7QM4X");
  });

  it("marks a cancelled booking's file cancelled, as a newer version of the event", () => {
    const booked = unfold(appointmentIcs(APPOINTMENT, NOW));
    const cancelled = unfold(
      appointmentIcs(
        { ...APPOINTMENT, status: "cancelled", cancelledAt: new Date("2027-03-02T12:00:00Z"), cancelledBy: "customer" },
        NOW,
      ),
    );
    expect(cancelled).toContain("STATUS:CANCELLED");
    const sequence = (fields: string[]) => Number(fields.find((f) => f.startsWith("SEQUENCE:"))?.slice(9));
    expect(sequence(cancelled)).toBeGreaterThan(sequence(booked));
  });

  it("escapes text", () => {
    expect(icsText("a\\b;c,d\ne\r\nf")).toBe("a\\\\b\\;c\\,d\\ne\\nf");
  });

  it("folds long lines at 75 octets without splitting a character", () => {
    const long = `DESCRIPTION:${"Zoë Brontë-Łukasiewicz, ".repeat(5)}`;
    expect(Buffer.byteLength(long)).toBeGreaterThan(120);
    const folded = foldLine(long);
    for (const line of folded.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").slice(1).every((line) => line.startsWith(" "))).toBe(true);
    expect(folded.replace(/\r\n /g, "")).toBe(long);
    const ics = appointmentIcs({ ...APPOINTMENT, staffName: "Zoë Brontë-Łukasiewicz the Second of Fernlow" }, NOW);
    for (const line of lines(ics)) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });
});
