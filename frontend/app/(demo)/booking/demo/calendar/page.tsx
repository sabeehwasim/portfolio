import type { Metadata } from "next";
import { Suspense } from "react";
import type { SearchParams } from "@/features/booking/book-flow";
import { calendarDate, weekOf } from "@/features/booking/calendar-layout";
import { CalendarView } from "@/features/booking/components/CalendarView";
import { CalendarSkeleton } from "@/features/booking/components/skeletons";
import { requireLiveCopy } from "@/features/booking/demo-session";
import { calendarDay, weekCounts } from "@/features/booking/queries/calendar";
import { studioDate } from "@/features/booking/time";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage({ searchParams }: PageProps<"/booking/demo/calendar">) {
  return (
    <Suspense fallback={<CalendarSkeleton />}>
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}

/** One day of the staff calendar, from 60 days back to 60 ahead; today without a date in the address. */
async function Calendar({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { db, sandboxId, now } = await requireLiveCopy();
  const today = studioDate(now);
  const asked = (await searchParams).date;
  const date = calendarDate(Array.isArray(asked) ? asked[0] : asked, today);
  const [day, counts] = await Promise.all([calendarDay(db, sandboxId, date), weekCounts(db, sandboxId, weekOf(date))]);
  return <CalendarView day={day} counts={counts} today={today} now={now} />;
}
