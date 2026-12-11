import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportsView } from "@/features/dashboard/components/ReportsView";
import { ReportsSkeleton } from "@/features/dashboard/components/skeletons";
import { requireLiveCopy } from "@/features/dashboard/demo-session";
import { parseReportDays, type SearchParams } from "@/features/dashboard/params";
import { getReport } from "@/features/dashboard/queries/reports";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage({ searchParams }: PageProps<"/dashboard/demo/reports">) {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

/** The visitor's report for the URL's period, or back to the start card without a live copy. */
async function Reports({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const days = parseReportDays(await searchParams);
  return <ReportsView report={await getReport(db, sandboxId, now, days)} />;
}
