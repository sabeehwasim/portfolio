import { calendarFile } from "@/features/booking/calendar-file";

/** "Add to calendar": the booking as a calendar file (see features/booking/calendar-file.ts). */
export async function GET(_request: Request, { params }: { params: Promise<{ ref: string }> }) {
  return calendarFile((await params).ref);
}
