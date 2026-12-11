import { Suspense } from "react";
import { ExpiredCard } from "@/features/dashboard/components/ExpiredCard";
import { TodaySkeleton } from "@/features/dashboard/components/skeletons";
import { StartCard } from "@/features/dashboard/components/StartCard";
import { TodayView } from "@/features/dashboard/components/TodayView";
import { getDemoContext } from "@/features/dashboard/demo-session";
import { getToday } from "@/features/dashboard/queries/today";

export default function DemoHomePage() {
  return (
    <Suspense fallback={<TodaySkeleton />}>
      <DemoHome />
    </Suspense>
  );
}

/** The front door: the start card, the expired card, or Today in the visitor's copy. */
async function DemoHome() {
  const { session, db, now } = await getDemoContext();
  if (session.state === "expired") return <ExpiredCard />;
  if (session.state === "none" || !db) return <StartCard />;
  return <TodayView data={await getToday(db, session.sandboxId, now)} now={now} />;
}
