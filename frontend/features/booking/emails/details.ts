import type { ChangeParty, EmailKind } from "@/db/schema/booking";

/**
 * What an email shows, frozen when it was "sent": a later change to the booking makes a new email rather than
 * rewriting an old one. Times are ISO instants; the email view writes them in the studio's time.
 */
export type EmailDetails = {
  firstName: string;
  service: string;
  stylist: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  ref: string;
  /** For a changed booking: the time it had before. */
  previous?: { startsAt: string; endsAt: string };
  /** For a cancelled booking: who cancelled it. */
  by?: ChangeParty;
};

export type EmailAppointment = {
  customerName: string;
  serviceName: string;
  staffName: string;
  startsAt: Date;
  endsAt: Date;
  priceCents: number;
  ref: string;
};

const SUBJECTS: Record<EmailKind, string> = {
  confirmed: "Your Fernlow booking is confirmed",
  changed: "Your Fernlow booking has changed",
  cancelled: "Your Fernlow booking is cancelled",
};

export function emailSubject(kind: EmailKind): string {
  return SUBJECTS[kind];
}

export function emailDetails(
  a: EmailAppointment,
  extra: { previous?: { startsAt: Date; endsAt: Date }; by?: ChangeParty } = {},
): EmailDetails {
  const details: EmailDetails = {
    firstName: a.customerName.trim().split(/\s+/)[0] ?? a.customerName,
    service: a.serviceName,
    stylist: a.staffName,
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt.toISOString(),
    priceCents: a.priceCents,
    ref: a.ref,
  };
  if (extra.previous) {
    details.previous = { startsAt: extra.previous.startsAt.toISOString(), endsAt: extra.previous.endsAt.toISOString() };
  }
  if (extra.by) details.by = extra.by;
  return details;
}
