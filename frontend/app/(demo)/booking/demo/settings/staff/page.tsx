import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SettingsSkeleton } from "@/features/booking/components/skeletons";
import { StaffCards } from "@/features/booking/components/StaffCards";
import { fernButton } from "@/features/booking/components/styles";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { listServicesForSettings, listStaffForSettings } from "@/features/booking/queries/settings";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Staff />
    </Suspense>
  );
}

async function Staff() {
  const { db, sandboxId, now } = await requireLiveCopy();
  const [staff, services] = await Promise.all([
    listStaffForSettings(db, sandboxId, now),
    listServicesForSettings(db, sandboxId),
  ]);
  return (
    <section aria-labelledby="staff-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="staff-heading" className="text-[20px] font-bold">
          Staff
        </h2>
        <Link href="/booking/demo/settings/staff/new" className={fernButton}>
          Add a stylist
        </Link>
      </div>
      <StaffCards staff={staff} serviceNames={new Map(services.map((s) => [s.id, s.name]))} />
    </section>
  );
}
