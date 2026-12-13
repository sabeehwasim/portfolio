import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { setStaffActiveAction } from "@/features/booking/actions";
import { ActionButton } from "@/features/booking/components/ActionButton";
import { ClosuresList } from "@/features/booking/components/ClosuresList";
import { SettingsSkeleton } from "@/features/booking/components/skeletons";
import { StaffForm } from "@/features/booking/components/StaffForm";
import { outlineButton, panel, textLink } from "@/features/booking/components/styles";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { idInput } from "@/features/booking/inputs";
import { closureRange, loadStaffForms } from "@/features/booking/settings-pages";

type Props = PageProps<"/booking/demo/settings/staff/[id]">;

export const metadata: Metadata = { title: "Edit stylist" };

export default function EditStaffPage({ params }: Props) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <EditStaff params={params} />
    </Suspense>
  );
}

/** A stylist's details and week, their days off, and whether customers can book them. */
async function EditStaff({ params }: { params: Props["params"] }) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const id = idInput.safeParse((await params).id);
  const { staff, services, blank } = await loadStaffForms(db, sandboxId, now);
  const member = id.success ? staff.find((m) => m.id === id.data) : undefined;
  const first = member?.name.split(" ")[0] ?? "";
  const { today, last } = closureRange(now);
  return (
    <div className="space-y-6">
      <section aria-labelledby="staff-heading">
        <Link href="/booking/demo/settings/staff" className={textLink}>
          Back to staff
        </Link>
        <h2 id="staff-heading" className="mt-3 mb-4 text-[20px] font-bold">
          {member ? `Edit ${member.name}` : "Stylist not found"}
        </h2>
        {member ? (
          <div className={`${panel} p-5 sm:p-6`}>
            <StaffForm member={member} blank={blank} services={services} />
          </div>
        ) : (
          <p className={`${panel} p-5`}>{"That stylist isn't in your demo copy."}</p>
        )}
      </section>
      {member && (
        <>
          <section aria-labelledby="days-off-heading" className={`${panel} p-5 sm:p-6`}>
            <h2 id="days-off-heading" className="mb-3 text-[18px] font-bold">
              Days off
            </h2>
            <ClosuresList closures={member.daysOff} staffId={member.id} today={today} last={last} />
          </section>
          <section aria-labelledby="active-heading" className={`${panel} p-5 sm:p-6`}>
            <h2 id="active-heading" className="text-[18px] font-bold">
              {member.active ? "Active" : "Inactive"}
            </h2>
            <p className="mt-1 mb-4 text-fl-muted">
              {member.active
                ? `Customers can book ${first}. Making a stylist inactive needs their upcoming bookings ` +
                  "moved or cancelled first."
                : `${first} doesn't appear to customers.`}
            </p>
            <ActionButton
              action={setStaffActiveAction}
              fields={{ id: member.id, active: member.active ? "false" : "true" }}
              label={member.active ? "Make inactive" : "Make active"}
              pendingLabel="Saving…"
              className={outlineButton}
            />
          </section>
        </>
      )}
    </div>
  );
}
