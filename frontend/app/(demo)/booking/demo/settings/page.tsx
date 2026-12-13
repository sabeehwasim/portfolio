import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ServicesTable } from "@/features/booking/components/ServicesTable";
import { SettingsSkeleton } from "@/features/booking/components/skeletons";
import { fernButton } from "@/features/booking/components/styles";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { listServicesForSettings, listStaffForSettings } from "@/features/booking/queries/settings";

export const metadata: Metadata = { title: "Services" };

export default function ServicesPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Services />
    </Suspense>
  );
}

async function Services() {
  const { db, sandboxId, now } = await requireLiveCopy();
  const [services, staff] = await Promise.all([
    listServicesForSettings(db, sandboxId),
    listStaffForSettings(db, sandboxId, now),
  ]);
  return (
    <section aria-labelledby="services-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="services-heading" className="text-[20px] font-bold">
          Services
        </h2>
        <Link href="/booking/demo/settings/services/new" className={fernButton}>
          Add a service
        </Link>
      </div>
      <ServicesTable services={services} staffNames={new Map(staff.map((m) => [m.id, m.name]))} />
    </section>
  );
}
