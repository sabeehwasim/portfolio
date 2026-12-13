import { STUDIO_NAME } from "./data/studio";
import type { AppointmentView } from "./queries/appointments";

/**
 * The "Add to calendar" file: one event in a standard calendar file (RFC 5545), written by hand. Lines end in CRLF
 * and are folded at 75 octets; times are UTC, so a clock-change day needs no time-zone block.
 */

const CRLF = "\r\n";
const MAX_OCTETS = 75;

/** Escapes a TEXT value: backslash, semicolon, comma and line breaks. */
export function icsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

const octetsOf = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};

/** Folds a content line into lines of at most 75 octets, each continuation starting with a space. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let octets = 0;
  for (const char of line) {
    const size = octetsOf(char);
    const limit = parts.length === 0 ? MAX_OCTETS : MAX_OCTETS - 1;
    if (octets + size > limit) {
      parts.push(current);
      current = "";
      octets = 0;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

/** 20270314T140000Z */
const utc = (instant: Date) => instant.toISOString().replace(/\.\d{3}/, "").replace(/[-:]/g, "");

/**
 * Each change makes a newer version of the same event (same UID), so a calendar that imported the old file can
 * replace it: the sequence is the seconds from booking to the latest change.
 */
function sequenceOf(a: AppointmentView): number {
  const latest = Math.max(a.changedAt?.getTime() ?? 0, a.cancelledAt?.getTime() ?? 0);
  return latest > a.bookedAt.getTime() ? Math.floor((latest - a.bookedAt.getTime()) / 1000) : 0;
}

export function appointmentIcs(a: AppointmentView, now: Date): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fernlow Hair Studio//Booking demo//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${a.ref}@fernlow.example`,
    `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(a.startsAt)}`,
    `DTEND:${utc(a.endsAt)}`,
    `SEQUENCE:${sequenceOf(a)}`,
    `SUMMARY:${icsText(`${a.serviceName} at Fernlow`)}`,
    `DESCRIPTION:${icsText(`With ${a.staffName}. Booking reference ${a.ref}.`)}`,
    `LOCATION:${icsText(`${STUDIO_NAME} (demo)`)}`,
    `STATUS:${a.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join(CRLF) + CRLF;
}
