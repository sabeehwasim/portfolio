import Link from "next/link";
import type { AppointmentStatus, EmailKind } from "@/db/schema/booking";
import { cancelBookingAction } from "../actions";
import { formatPrice } from "../price";
import type { AppointmentView } from "../queries/appointments";
import { formatDuration, formatLongDate, formatShortDay, formatTime, formatTimeRange, studioDate } from "../time";
import { CancelDialog } from "./CancelDialog";
import { fernButton, outlineButton, panel } from "./styles";

const STATUS_WORDS: Record<AppointmentStatus, string> = {
  booked: "Booked",
  done: "Done",
  no_show: "Missed",
  cancelled: "Cancelled",
};

const EMAIL_LINKS: Record<EmailKind, string> = {
  confirmed: "View the confirmation email",
  changed: "View the email about the change",
  cancelled: "View the cancellation email",
};

/**
 * One booking as its customer sees it: what, who, when, the price and the reference, with "Change time" and
 * "Cancel booking" while they're allowed, or one plain line saying why not.
 */
export function BookingCard({
  booking,
  lock,
  email,
}: {
  booking: AppointmentView;
  /** Why the customer can't change it now, or null. */
  lock: string | null;
  /** The latest email about it. */
  email: { id: number; kind: EmailKind } | null;
}) {
  const date = studioDate(booking.startsAt);
  const rows = [
    ["Stylist", booking.staffName],
    ["Date", formatLongDate(date)],
    ["Time", formatTimeRange(booking.startsAt, booking.endsAt)],
    ["Length", formatDuration(booking.durationMinutes)],
    ["Price", formatPrice(booking.priceCents)],
    ["Reference", booking.ref],
  ];
  const cancelled = booking.status === "cancelled";
  return (
    <section aria-labelledby="booking-heading" className={`${panel} overflow-hidden`}>
      <div className="flex items-start justify-between gap-4 border-b border-fl-line px-5 py-4 sm:px-6">
        <h2 id="booking-heading" className="text-[20px] leading-snug font-bold">
          {booking.serviceName}
        </h2>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${
            cancelled ? "bg-fl-danger/10 text-fl-danger line-through decoration-1" : "bg-fl-fern-soft text-fl-fern"
          }`}
        >
          {STATUS_WORDS[booking.status]}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 px-5 py-5 sm:grid-cols-3 sm:px-6">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[12px] font-semibold text-fl-muted">{label}</dt>
            <dd className={`mt-0.5 font-semibold ${label === "Reference" ? "font-mono tracking-wider" : ""}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-3 border-t border-fl-line px-5 py-4 sm:px-6">
        <a href={`/booking/demo/bookings/${booking.ref}/calendar.ics`} download className={outlineButton}>
          Add to calendar
        </a>
        {email && (
          <Link href={`/booking/demo/emails/${email.id}`} className={outlineButton}>
            {EMAIL_LINKS[email.kind]}
          </Link>
        )}
      </div>
      <div className="border-t border-fl-line bg-fl-page/60 px-5 py-4 sm:px-6">
        {lock ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold">{lock}</p>
            {cancelled && (
              <Link href={`/booking/demo?service=${booking.serviceId}`} className={fernButton}>
                Book again
              </Link>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Link href={`/booking/demo/bookings/${booking.ref}/change`} className={fernButton}>
              Change time
            </Link>
            <CancelDialog
              action={cancelBookingAction}
              bookingRef={booking.ref}
              question={`Cancel your ${booking.serviceName} on ${formatShortDay(date)} at ${formatTime(booking.startsAt)}?`}
              detail="The time goes back on the calendar and you get an email saying it's cancelled."
            />
          </div>
        )}
      </div>
    </section>
  );
}
