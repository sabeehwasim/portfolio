import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadChangeFlow } from "@/features/booking/change-flow";
import { BookingMissing } from "@/features/booking/components/BookingView";
import { ChangeView } from "@/features/booking/components/ChangeView";
import { BookSkeleton } from "@/features/booking/components/skeletons";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { refInput } from "@/features/booking/inputs";
import type { Who } from "@/features/booking/slots";

type Props = PageProps<"/booking/demo/calendar/[ref]/move">;

export const metadata: Metadata = { title: "Move appointment" };

export default function MoveAppointmentPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<BookSkeleton />}>
      <Move params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** The studio's Move: any free time from now to 60 days ahead, then back to the appointment once it has started. */
async function Move({ params, searchParams }: Props) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const ref = refInput.safeParse((await params).ref);
  if (!ref.success) return <BookingMissing />;
  const flow = await loadChangeFlow(db, sandboxId, ref.data, await searchParams, now, "studio");
  if (flow.status === "missing") return <BookingMissing />;
  if (flow.status === "locked") redirect(`/booking/demo/calendar/${ref.data}`);
  const base = `/booking/demo/calendar/${ref.data}/move`;
  const hrefFor = ({ who, date, start }: { who?: Who; date?: string; start?: Date }) => {
    const query = new URLSearchParams();
    if (who !== undefined) query.set("stylist", String(who));
    if (date) query.set("date", date);
    if (start) query.set("start", start.toISOString());
    return `${base}?${query.toString()}`;
  };
  return (
    <ChangeView
      by="studio"
      booking={flow.booking}
      stylists={flow.stylists}
      who={flow.who}
      time={flow.time}
      chosen={flow.chosen}
      taken={flow.taken}
      hrefFor={hrefFor}
    />
  );
}
