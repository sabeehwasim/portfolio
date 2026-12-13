import type { Metadata } from "next";
import { Suspense } from "react";
import { ClosuresList } from "@/features/booking/components/ClosuresList";
import { OpeningHoursForm } from "@/features/booking/components/OpeningHoursForm";
import { SettingsSkeleton } from "@/features/booking/components/skeletons";
import { panel } from "@/features/booking/components/styles";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { loadStudioHours } from "@/features/booking/queries/settings";
import { closureRange } from "@/features/booking/settings-pages";

export const metadata: Metadata = { title: "Opening hours" };

export default function HoursPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Hours />
    </Suspense>
  );
}

/** The studio's week and its closures. Closing a day with bookings keeps them, and says how many need moving. */
async function Hours() {
  const { db, sandboxId, now } = await requireLiveCopy();
  const { hours, closures } = await loadStudioHours(db, sandboxId, now);
  const { today, last } = closureRange(now);
  return (
    <div className="space-y-6">
      <section aria-labelledby="hours-heading" className={`${panel} p-5 sm:p-6`}>
        <h2 id="hours-heading" className="text-[20px] font-bold">
          Opening hours
        </h2>
        <p className="mt-1 mb-4 text-fl-muted">Times are New York time. Shorter hours keep the bookings already made.</p>
        <OpeningHoursForm hours={hours} />
      </section>
      <section aria-labelledby="closures-heading" className={`${panel} p-5 sm:p-6`}>
        <h2 id="closures-heading" className="text-[20px] font-bold">
          Closures
        </h2>
        <p className="mt-1 mb-4 text-fl-muted">Close the studio for a day, from today to 90 days ahead.</p>
        <ClosuresList closures={closures} staffId={null} today={today} last={last} />
      </section>
    </div>
  );
}
