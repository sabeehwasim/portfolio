import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailsView } from "@/features/booking/components/EmailsView";
import { EmailsSkeleton } from "@/features/booking/components/skeletons";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { findEmail, listEmails } from "@/features/booking/queries/emails";

export const metadata: Metadata = { title: "Sent emails" };

export default function EmailsPage() {
  return (
    <Suspense fallback={<EmailsSkeleton />}>
      <Emails />
    </Suspense>
  );
}

/** The list, with the newest email beside it on desktop. */
async function Emails() {
  const { db, sandboxId } = await requireLiveCopy();
  const emails = await listEmails(db, sandboxId);
  const newest = emails[0] ? await findEmail(db, sandboxId, emails[0].id) : null;
  return <EmailsView emails={emails} email={newest} chosen={false} />;
}
