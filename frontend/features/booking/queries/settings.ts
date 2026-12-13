import { and, asc, eq, gt, gte, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appointments, closures, openingHours, services, staff, staffHours, staffServices } from "@/db/schema";
import type { Span } from "../slots";
import { studioDate } from "../time";

export type ServiceState = "bookable" | "hidden" | "unstaffed";

export type ServiceSettings = {
  id: number;
  name: string;
  category: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
  hidden: boolean;
  /** Every stylist linked to it, active or not, in the stylists' order. */
  staffIds: number[];
  /** Hidden; else "unstaffed" when no active stylist does it; else bookable. */
  state: ServiceState;
};

export type DayOff = { id: number; date: string; reason: string };

export type StaffSettings = {
  id: number;
  name: string;
  title: string;
  colour: string;
  active: boolean;
  serviceIds: number[];
  /** Index = weekday (0 = Monday); null on a weekday they don't work. */
  hours: (Span | null)[];
  /** Days off from today on, soonest first. */
  daysOff: DayOff[];
  /** Booked appointments that haven't started. */
  upcoming: number;
};

export type StudioHours = {
  /** Index = weekday (0 = Monday); null when the studio is closed that weekday. */
  hours: (Span | null)[];
  /** Whole-studio closures from today on, soonest first. */
  closures: DayOff[];
};

/** Every service in the copy, hidden ones too, in the order customers see them. */
export async function listServicesForSettings(db: Db, sandboxId: string): Promise<ServiceSettings[]> {
  const [rows, links] = await Promise.all([
    db.select().from(services).where(eq(services.sandboxId, sandboxId)).orderBy(asc(services.position), asc(services.id)),
    db
      .select({ serviceId: staffServices.serviceId, staffId: staffServices.staffId, active: staff.active })
      .from(staffServices)
      .innerJoin(staff, and(eq(staff.sandboxId, staffServices.sandboxId), eq(staff.id, staffServices.staffId)))
      .where(eq(staffServices.sandboxId, sandboxId))
      .orderBy(asc(staff.position), asc(staff.id)),
  ]);
  return rows.map((row) => {
    const linked = links.filter((link) => link.serviceId === row.id);
    const state: ServiceState = row.hidden ? "hidden" : linked.some((link) => link.active) ? "bookable" : "unstaffed";
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      description: row.description,
      durationMinutes: row.durationMinutes,
      priceCents: row.priceCents,
      hidden: row.hidden,
      staffIds: linked.map((link) => link.staffId),
      state,
    };
  });
}

/** Every stylist with their services, week, days off from today and count of upcoming bookings. */
export async function listStaffForSettings(db: Db, sandboxId: string, now: Date): Promise<StaffSettings[]> {
  const today = studioDate(now);
  const [members, links, shifts, off, booked] = await Promise.all([
    db.select().from(staff).where(eq(staff.sandboxId, sandboxId)).orderBy(asc(staff.position), asc(staff.id)),
    db
      .select({ staffId: staffServices.staffId, serviceId: staffServices.serviceId })
      .from(staffServices)
      .innerJoin(services, and(eq(services.sandboxId, staffServices.sandboxId), eq(services.id, staffServices.serviceId)))
      .where(eq(staffServices.sandboxId, sandboxId))
      .orderBy(asc(services.position), asc(services.id)),
    db.select().from(staffHours).where(eq(staffHours.sandboxId, sandboxId)),
    db
      .select({ id: closures.id, staffId: closures.staffId, date: closures.date, reason: closures.reason })
      .from(closures)
      .where(and(eq(closures.sandboxId, sandboxId), gte(closures.date, today)))
      .orderBy(asc(closures.date), asc(closures.id)),
    db
      .select({ staffId: appointments.staffId })
      .from(appointments)
      .where(and(eq(appointments.sandboxId, sandboxId), eq(appointments.status, "booked"), gt(appointments.startsAt, now))),
  ]);
  return members.map((member) => ({
    id: member.id,
    name: member.name,
    title: member.title,
    colour: member.colour,
    active: member.active,
    serviceIds: links.filter((link) => link.staffId === member.id).map((link) => link.serviceId),
    hours: Array.from({ length: 7 }, (_, weekday) => {
      const row = shifts.find((s) => s.staffId === member.id && s.weekday === weekday);
      return row ? { starts: row.starts, ends: row.ends } : null;
    }),
    daysOff: off
      .filter((closure) => closure.staffId === member.id)
      .map(({ id, date, reason }) => ({ id, date, reason })),
    upcoming: booked.filter((a) => a.staffId === member.id).length,
  }));
}

/** The studio's week and its closures from today on. */
export async function loadStudioHours(db: Db, sandboxId: string, now: Date): Promise<StudioHours> {
  const [hours, closed] = await Promise.all([
    db.select().from(openingHours).where(eq(openingHours.sandboxId, sandboxId)),
    db
      .select({ id: closures.id, date: closures.date, reason: closures.reason })
      .from(closures)
      .where(and(eq(closures.sandboxId, sandboxId), isNull(closures.staffId), gte(closures.date, studioDate(now))))
      .orderBy(asc(closures.date), asc(closures.id)),
  ]);
  return {
    hours: Array.from({ length: 7 }, (_, weekday) => {
      const row = hours.find((h) => h.weekday === weekday);
      return row && row.opens !== null && row.closes !== null ? { starts: row.opens, ends: row.closes } : null;
    }),
    closures: closed,
  };
}
