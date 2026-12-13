import type { Metadata } from "next";
import { Suspense } from "react";
import { AppointmentPanel } from "@/features/booking/components/AppointmentPanel";
import { BookingMissing } from "@/features/booking/components/BookingView";
import { BookingSkeleton } from "@/features/booking/components/skeletons";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { refInput } from "@/features/booking/inputs";
import { findAppointment } from "@/features/booking/queries/appointments";
import { latestEmailFor } from "@/features/booking/queries/emails";

type Props = PageProps<"/booking/demo/calendar/[ref]">;

export const metadata: Metadata = { title: "Appointment" };

export default function AppointmentPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<BookingSkeleton />}>
      <Appointment params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** One appointment as staff see it, or a note when the copy has no such booking. */
async function Appointment({ params, searchParams }: Props) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const ref = refInput.safeParse((await params).ref);
  const a = ref.success ? await findAppointment(db, sandboxId, ref.data) : null;
  if (!a) return <BookingMissing />;
  const moved = (await searchParams).moved === "1";
  return <AppointmentPanel a={a} now={now} email={await latestEmailFor(db, sandboxId, a.id)} moved={moved} />;
}
