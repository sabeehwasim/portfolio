import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingMissing, type BookingNotice, BookingView } from "@/features/booking/components/BookingView";
import { BookingSkeleton } from "@/features/booking/components/skeletons";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { refInput } from "@/features/booking/inputs";
import { changeLock } from "@/features/booking/mutations";
import { findAppointment } from "@/features/booking/queries/appointments";
import { latestEmailFor } from "@/features/booking/queries/emails";

type Props = PageProps<"/booking/demo/bookings/[ref]">;

export const metadata: Metadata = { title: "Your booking" };

export default function BookingPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<BookingSkeleton />}>
      <Booking params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** One booking in the visitor's copy, as its customer sees it; a note when the copy has no such booking. */
async function Booking({ params, searchParams }: Props) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const ref = refInput.safeParse((await params).ref);
  const booking = ref.success ? await findAppointment(db, sandboxId, ref.data) : null;
  if (!booking) return <BookingMissing />;
  const query = await searchParams;
  const notice: BookingNotice =
    query.new === "1" ? "new" : query.changed === "1" ? "changed" : query.cancelled === "1" ? "cancelled" : null;
  return (
    <BookingView
      booking={booking}
      lock={changeLock(booking, "customer", now)}
      email={await latestEmailFor(db, sandboxId, booking.id)}
      notice={notice}
    />
  );
}
