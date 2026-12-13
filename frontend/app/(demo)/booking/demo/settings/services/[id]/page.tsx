import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ServiceForm } from "@/features/booking/components/ServiceForm";
import { SettingsSkeleton } from "@/features/booking/components/skeletons";
import { panel, textLink } from "@/features/booking/components/styles";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { idInput } from "@/features/booking/inputs";
import { listServicesForSettings, listStaffForSettings } from "@/features/booking/queries/settings";

export const metadata: Metadata = { title: "Edit service" };

type Props = PageProps<"/booking/demo/settings/services/[id]">;

export default function EditServicePage({ params }: Props) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <EditService params={params} />
    </Suspense>
  );
}

async function EditService({ params }: { params: Props["params"] }) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const id = idInput.safeParse((await params).id);
  const [services, staff] = await Promise.all([
    listServicesForSettings(db, sandboxId),
    listStaffForSettings(db, sandboxId, now),
  ]);
  const service = id.success ? services.find((s) => s.id === id.data) : undefined;
  return (
    <section aria-labelledby="service-heading">
      <Link href="/booking/demo/settings" className={textLink}>
        Back to services
      </Link>
      <h2 id="service-heading" className="mt-3 mb-4 text-[20px] font-bold">
        {service ? `Edit ${service.name}` : "Service not found"}
      </h2>
      {service ? (
        <div className={`${panel} p-5 sm:p-6`}>
          <ServiceForm service={service} stylists={staff.map((m) => ({ id: m.id, name: m.name, active: m.active }))} />
        </div>
      ) : (
        <p className={`${panel} p-5`}>{"That service isn't in your demo copy."}</p>
      )}
    </section>
  );
}
