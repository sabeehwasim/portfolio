import { Suspense } from "react";
import { ExpiredCard } from "@/features/dashboard/components/ExpiredCard";
import { TodaySkeleton } from "@/features/dashboard/components/skeletons";
import { StartCard } from "@/features/dashboard/components/StartCard";
import { TodayHeader } from "@/features/dashboard/components/TodayHeader";
import { getDemoContext } from "@/features/dashboard/demo-session";
import { storeDate } from "@/features/dashboard/time";

export default function DemoHomePage() {
  return (
    <Suspense fallback={<TodaySkeleton />}>
      <DemoHome />
    </Suspense>
  );
}

/** The front door: the start card, the expired card, or Today in the visitor's copy. */
async function DemoHome() {
  const { session, now } = await getDemoContext();
  if (session.state === "none") return <StartCard />;
  if (session.state === "expired") return <ExpiredCard />;
  return <TodayHeader today={storeDate(now)} />;
}
