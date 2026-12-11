import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink } from "@/features/dashboard/components/BackLink";
import { ImportForm } from "@/features/dashboard/components/ImportForm";
import { ImportSkeleton } from "@/features/dashboard/components/skeletons";
import { requireLiveCopy } from "@/features/dashboard/demo-session";

export const metadata: Metadata = { title: "Import CSV" };

export default function ImportPage() {
  return (
    <Suspense fallback={<ImportSkeleton />}>
      <Import />
    </Suspense>
  );
}

/** The import steps for the visitor's copy, or back to the start card without a live one. */
async function Import() {
  await requireLiveCopy();
  return (
    <div>
      <BackLink href="/dashboard/demo/inventory">Back to inventory</BackLink>
      <h1 className="mb-[18px] text-[34px] leading-none font-extrabold tracking-[-0.025em]">Import CSV</h1>
      <ImportForm />
    </div>
  );
}
