import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SettingsSkeleton } from "@/features/booking/components/skeletons";
import { StaffForm } from "@/features/booking/components/StaffForm";
import { panel, textLink } from "@/features/booking/components/styles";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { loadStaffForms } from "@/features/booking/settings-pages";

export const metadata: Metadata = { title: "Add a stylist" };

export default function NewStaffPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <NewStaff />
    </Suspense>
  );
}

async function NewStaff() {
  const { db, sandboxId, now } = await requireLiveCopy();
  const { services, blank } = await loadStaffForms(db, sandboxId, now);
  return (
    <section aria-labelledby="staff-heading">
      <Link href="/booking/demo/settings/staff" className={textLink}>
        Back to staff
      </Link>
      <h2 id="staff-heading" className="mt-3 mb-4 text-[20px] font-bold">
        Add a stylist
      </h2>
      <div className={`${panel} p-5 sm:p-6`}>
        <StaffForm member={null} blank={blank} services={services} />
      </div>
    </section>
  );
}
