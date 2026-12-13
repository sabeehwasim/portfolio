import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ServiceForm } from "@/features/booking/components/ServiceForm";
import { SettingsSkeleton } from "@/features/booking/components/skeletons";
import { panel, textLink } from "@/features/booking/components/styles";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { listStaffForSettings } from "@/features/booking/queries/settings";

export const metadata: Metadata = { title: "Add a service" };

export default function NewServicePage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <NewService />
    </Suspense>
  );
}

async function NewService() {
  const { db, sandboxId, now } = await requireLiveCopy();
  const staff = await listStaffForSettings(db, sandboxId, now);
  return (
    <section aria-labelledby="service-heading">
      <Link href="/booking/demo/settings" className={textLink}>
        Back to services
      </Link>
      <h2 id="service-heading" className="mt-3 mb-4 text-[20px] font-bold">
        Add a service
      </h2>
      <div className={`${panel} p-5 sm:p-6`}>
        <ServiceForm service={null} stylists={staff.map((m) => ({ id: m.id, name: m.name, active: m.active }))} />
      </div>
    </section>
  );
}
