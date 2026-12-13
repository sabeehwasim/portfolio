import { Suspense } from "react";
import { type SearchParams, loadBookFlow } from "@/features/booking/book-flow";
import { BookView } from "@/features/booking/components/BookView";
import { ExpiredCard } from "@/features/booking/components/ExpiredCard";
import { BookSkeleton } from "@/features/booking/components/skeletons";
import { StartCard } from "@/features/booking/components/StartCard";
import { getDemoContext } from "@/features/booking/demo-session";

export default function BookingDemoPage({ searchParams }: PageProps<"/booking/demo">) {
  return (
    <Suspense fallback={<BookSkeleton />}>
      <DemoHome searchParams={searchParams} />
    </Suspense>
  );
}

/** The front door: the start card, the expired card, or the booking steps in the visitor's copy. */
async function DemoHome({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { session, db, now } = await getDemoContext();
  if (session.state === "expired") return <ExpiredCard />;
  if (session.state === "none" || !db) return <StartCard />;
  return <BookView flow={await loadBookFlow(db, session.sandboxId, await searchParams, now)} />;
}
