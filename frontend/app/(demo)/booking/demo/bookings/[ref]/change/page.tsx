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

type Props = PageProps<"/booking/demo/bookings/[ref]/change">;

export const metadata: Metadata = { title: "Change time" };

export default function ChangeTimePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<BookSkeleton />}>
      <ChangeTime params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** The booking's change-time step, or back to the booking when it can't be changed any more. */
async function ChangeTime({ params, searchParams }: Props) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const ref = refInput.safeParse((await params).ref);
  if (!ref.success) return <BookingMissing />;
  const flow = await loadChangeFlow(db, sandboxId, ref.data, await searchParams, now);
  if (flow.status === "missing") return <BookingMissing />;
  if (flow.status === "locked") redirect(`/booking/demo/bookings/${ref.data}`);
  const base = `/booking/demo/bookings/${ref.data}/change`;
  const hrefFor = ({ who, date, start }: { who?: Who; date?: string; start?: Date }) => {
    const query = new URLSearchParams();
    if (who !== undefined) query.set("stylist", String(who));
    if (date) query.set("date", date);
    if (start) query.set("start", start.toISOString());
    return `${base}?${query.toString()}`;
  };
  return (
    <ChangeView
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
