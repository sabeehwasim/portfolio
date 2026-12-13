import Link from "next/link";
import type { EmailKind } from "@/db/schema/booking";
import type { AppointmentView } from "../queries/appointments";
import { studioDate } from "../time";
import { BookingCard } from "./BookingCard";
import { ForgetDetails } from "./ForgetDetails";
import { textLink } from "./styles";

export type BookingNotice = "new" | "changed" | "cancelled" | null;

const NOTICES = {
  changed: "Booking changed. We've sent you an email with the new time.",
  cancelled: "Booking cancelled. We've sent you an email to confirm it.",
} as const;

/** One booking's page: "You're booked" on the first visit, or the booking with a note of what just changed. */
export function BookingView({
  booking,
  lock,
  email,
  notice,
}: {
  booking: AppointmentView;
  lock: string | null;
  email: { id: number; kind: EmailKind } | null;
  notice: BookingNotice;
}) {
  const isNew = notice === "new" && booking.status === "booked";
  return (
    <div className="mx-auto max-w-[720px]">
      <header>
        <h1 className="text-[30px] leading-tight font-extrabold tracking-[-0.02em] sm:text-[36px]">
          {isNew ? "You're booked" : "Your booking"}
        </h1>
        {isNew && <ForgetDetails />}
        {isNew && (
          <p className="mt-2 text-[15px] text-fl-muted">
            {`We've sent a confirmation to ${booking.customerEmail}. Keep your reference to change or cancel it.`}
          </p>
        )}
      </header>
      {(notice === "changed" || notice === "cancelled") && (
        <p role="status" className="mt-5 rounded-xl bg-fl-fern-soft px-4 py-3 font-semibold">
          {NOTICES[notice]}
        </p>
      )}
      <div className="mt-6">
        <BookingCard booking={booking} lock={lock} email={email} />
      </div>
      <p className="mt-6 rounded-xl border border-dashed border-fl-line px-4 py-3 text-[14px] text-fl-muted">
        In this demo you can also{" "}
        <Link href={`/booking/demo/calendar?date=${studioDate(booking.startsAt)}`} className={textLink}>
          see it on the staff calendar
        </Link>
        .
      </p>
    </div>
  );
}

/** A reference that isn't in the visitor's copy. */
export function BookingMissing() {
  return (
    <div className="mx-auto max-w-[720px] rounded-2xl border border-fl-line bg-fl-surface p-6 sm:p-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em]">{"We couldn't find that booking in your demo copy"}</h1>
      <p className="mt-2 text-fl-muted">Check the reference, or make a new booking.</p>
      <Link href="/booking/demo" className={`mt-5 inline-block ${textLink}`}>
        Book an appointment
      </Link>
    </div>
  );
}
