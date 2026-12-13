import { and, eq, gt, gte, lt, lte, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appointments, closures, openingHours, staff, staffHours, staffServices } from "@/db/schema";
import type { Schedule } from "../slots";
import { addDays, atStudioTime } from "../time";

/**
 * What the slot engine needs for the dates `from` to `to` (inclusive): the studio's week, every stylist with their
 * services and shifts, the closures on those dates, and the appointments that aren't cancelled overlapping them.
 */
export async function loadSchedule(db: Db, sandboxId: string, from: string, to: string): Promise<Schedule> {
  const start = atStudioTime(from, 0);
  const end = atStudioTime(addDays(to, 1), 0);
  const [hours, members, links, shifts, closed, booked] = await Promise.all([
    db.select().from(openingHours).where(eq(openingHours.sandboxId, sandboxId)),
    db.select({ id: staff.id, active: staff.active }).from(staff).where(eq(staff.sandboxId, sandboxId)),
    db.select().from(staffServices).where(eq(staffServices.sandboxId, sandboxId)),
    db.select().from(staffHours).where(eq(staffHours.sandboxId, sandboxId)),
    db
      .select({ date: closures.date, staffId: closures.staffId })
      .from(closures)
      .where(and(eq(closures.sandboxId, sandboxId), gte(closures.date, from), lte(closures.date, to))),
    db
      .select({
        id: appointments.id,
        staffId: appointments.staffId,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        status: appointments.status,
      })
      .from(appointments)
      .where(
        and(
          eq(appointments.sandboxId, sandboxId),
          ne(appointments.status, "cancelled"),
          lt(appointments.startsAt, end),
          gt(appointments.endsAt, start),
        ),
      ),
  ]);
  return {
    openingHours: Array.from({ length: 7 }, (_, weekday) => {
      const row = hours.find((h) => h.weekday === weekday);
      return row && row.opens !== null && row.closes !== null ? { starts: row.opens, ends: row.closes } : null;
    }),
    staff: members.map((member) => ({
      id: member.id,
      active: member.active,
      serviceIds: links.filter((l) => l.staffId === member.id).map((l) => l.serviceId),
      hours: Array.from({ length: 7 }, (_, weekday) => {
        const row = shifts.find((s) => s.staffId === member.id && s.weekday === weekday);
        return row ? { starts: row.starts, ends: row.ends } : null;
      }),
    })),
    closures: closed,
    appointments: booked,
  };
}
