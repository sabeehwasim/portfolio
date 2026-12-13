import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailsView } from "@/features/booking/components/EmailsView";
import { EmailsSkeleton } from "@/features/booking/components/skeletons";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { idInput } from "@/features/booking/inputs";
import { findEmail, listEmails } from "@/features/booking/queries/emails";

type Props = PageProps<"/booking/demo/emails/[id]">;

export const metadata: Metadata = { title: "Email" };

export default function EmailPage({ params }: Props) {
  return (
    <Suspense fallback={<EmailsSkeleton />}>
      <Email params={params} />
    </Suspense>
  );
}

/** One email: on its own on phones, beside the list on desktop. */
async function Email({ params }: { params: Props["params"] }) {
  const { db, sandboxId } = await requireLiveCopy();
  const id = idInput.safeParse((await params).id);
  const [emails, email] = await Promise.all([
    listEmails(db, sandboxId),
    id.success ? findEmail(db, sandboxId, id.data) : Promise.resolve(null),
  ]);
  return <EmailsView emails={emails} email={email} chosen />;
}
