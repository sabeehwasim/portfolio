import { and, count, eq, gt, gte, inArray, lt, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appointments, closures, openingHours, services, staff, staffHours, staffServices } from "@/db/schema";
import { SERVICE_NAME_UNIQUE, STAFF_NAME_UNIQUE } from "@/db/schema/booking";
import { pgConstraint, pgErrorCode, UNIQUE_VIOLATION } from "@/lib/pg-errors";
import type { ClosureFields, ServiceFields, StaffFields, WeekHours } from "./inputs";
import { addDays, atStudioTime, studioDate } from "./time";

/**
 * The owner's settings: services, stylists, the studio's week and closures. Every change takes effect at once, since
 * the booking pages read the same tables. Changes that leave bookings outside the new rules are allowed: the bookings
 * stay, and closing a day says how many still need moving.
 */

/** How big one copy's settings may grow, so one visitor can't grow a copy without end. */
export const SETTINGS_CAPS = { services: 30, staff: 12, closures: 60 } as const;
export const CLOSURE_DAYS_AHEAD = 90;

/** A refusal, with the form field it is about when there is one. */
export type Refusal = { status: "invalid"; message: string; field?: string };
export type SaveResult = { status: "saved"; id: number } | Refusal | { status: "full" };
export type SettingResult = { status: "saved" } | Refusal;
export type ClosureResult =
  | { status: "added"; bookingsThatDay: number }
  | Refusal
  | { status: "full" };

export const NOT_IN_COPY = {
  service: "That service isn't in your demo copy.",
  staff: "That stylist isn't in your demo copy.",
} as const;

const ATTEMPTS = 3;

type ServiceFieldsRow = Omit<typeof services.$inferInsert, "sandboxId" | "id" | "position">;

const invalid = (message: string, field?: string): Refusal =>
  field ? { status: "invalid", message, field } : { status: "invalid", message };
const firstName = (name: string) => name.trim().split(/\s+/)[0];
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Runs an insert that took the copy's next id, trying again when another write took that id first. */
async function withNextId<T>(write: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await write();
    } catch (error) {
      if (pgErrorCode(error) !== UNIQUE_VIOLATION || nameClash(error) || attempt >= ATTEMPTS) throw error;
    }
  }
}

/** The name index refused the write: another save with the same name got there first. */
function nameClash(error: unknown): boolean {
  const name = pgConstraint(error);
  return pgErrorCode(error) === UNIQUE_VIOLATION && (name === SERVICE_NAME_UNIQUE || name === STAFF_NAME_UNIQUE);
}

/** Keeps only the ids that are rows of `table` in this copy, so a forged id links nothing. */
async function idsInCopy(db: Db, table: typeof services | typeof staff, sandboxId: string, ids: number[]) {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.sandboxId, sandboxId), inArray(table.id, ids)));
  return rows.map((row) => row.id);
}

/**
 * Makes one service's stylists (or one stylist's services) exactly `ids`: drops the others, then adds the new ones.
 * Without transactions, a failed save leaves the links both had, never none.
 */
async function replaceLinks(db: Db, sandboxId: string, owner: { serviceId: number } | { staffId: number }, ids: number[]) {
  const [ownColumn, ownId, otherColumn] =
    "serviceId" in owner
      ? [staffServices.serviceId, owner.serviceId, staffServices.staffId]
      : [staffServices.staffId, owner.staffId, staffServices.serviceId];
  await db
    .delete(staffServices)
    .where(
      and(
        eq(staffServices.sandboxId, sandboxId),
        eq(ownColumn, ownId),
        ids.length > 0 ? notInArray(otherColumn, ids) : undefined,
      ),
    );
  if (ids.length === 0) return;
  await db
    .insert(staffServices)
    .values(
      ids.map((id) =>
        "serviceId" in owner
          ? { sandboxId, serviceId: owner.serviceId, staffId: id }
          : { sandboxId, staffId: owner.staffId, serviceId: id },
      ),
    )
    .onConflictDoNothing();
}

/** Adds a service (no `id`) or changes one, with the stylists who do it. */
export async function saveService(db: Db, sandboxId: string, input: ServiceFields, id?: number): Promise<SaveResult> {
  const existing = await db
    .select({ id: services.id, name: services.name })
    .from(services)
    .where(eq(services.sandboxId, sandboxId));
  if (id !== undefined && !existing.some((s) => s.id === id)) return invalid(NOT_IN_COPY.service);
  const clash = existing.find((s) => s.id !== id && sameName(s.name, input.name));
  if (clash) return invalid(`There's already a service called ${clash.name}.`, "name");

  const fields = {
    name: input.name,
    category: input.category,
    description: input.description,
    durationMinutes: input.durationMinutes,
    priceCents: input.priceDollars * 100,
    hidden: input.hidden,
  };
  if (id === undefined && existing.length >= SETTINGS_CAPS.services) return { status: "full" };
  let serviceId: number;
  try {
    serviceId = await writeService(db, sandboxId, fields, id);
  } catch (error) {
    if (nameClash(error)) return invalid(`There's already a service called ${input.name}.`, "name");
    throw error;
  }
  await replaceLinks(db, sandboxId, { serviceId }, await idsInCopy(db, staff, sandboxId, input.staffIds));
  return { status: "saved", id: serviceId };
}

/** Writes a new service with the next id, or changes one; returns its id. */
async function writeService(db: Db, sandboxId: string, fields: ServiceFieldsRow, id?: number) {
  let serviceId = id;
  if (serviceId === undefined) {
    serviceId = await withNextId(async () => {
      const [next] = await db
        .select({
          id: sql<number>`coalesce(max(${services.id}), 0)::int + 1`,
          position: sql<number>`coalesce(max(${services.position}), 0)::int + 1`,
        })
        .from(services)
        .where(eq(services.sandboxId, sandboxId));
      await db.insert(services).values({ sandboxId, id: next.id, position: next.position, ...fields });
      return next.id;
    });
  } else {
    await db
      .update(services)
      .set(fields)
      .where(and(eq(services.sandboxId, sandboxId), eq(services.id, serviceId)));
  }
  return serviceId;
}

/** Hides a service from customers, or shows it again. False when it isn't in the copy. */
export async function setServiceHidden(db: Db, sandboxId: string, id: number, hidden: boolean): Promise<boolean> {
  const rows = await db
    .update(services)
    .set({ hidden })
    .where(and(eq(services.sandboxId, sandboxId), eq(services.id, id)))
    .returning({ id: services.id });
  return rows.length > 0;
}

/** Makes one stylist's week exactly `hours`: drops the weekdays they no longer work, then writes the rest. */
async function replaceHours(db: Db, sandboxId: string, staffId: number, hours: WeekHours) {
  const working = hours.flatMap((span, weekday) =>
    span ? [{ sandboxId, staffId, weekday, starts: span.starts, ends: span.ends }] : [],
  );
  await db.delete(staffHours).where(
    and(
      eq(staffHours.sandboxId, sandboxId),
      eq(staffHours.staffId, staffId),
      working.length > 0
        ? notInArray(
            staffHours.weekday,
            working.map((w) => w.weekday),
          )
        : undefined,
    ),
  );
  if (working.length === 0) return;
  await db
    .insert(staffHours)
    .values(working)
    .onConflictDoUpdate({
      target: [staffHours.sandboxId, staffHours.staffId, staffHours.weekday],
      set: { starts: sql`excluded.starts`, ends: sql`excluded.ends` },
    });
}

/** Adds a stylist (no `id`) or changes one: name, title, colour, services and week. */
export async function saveStaff(db: Db, sandboxId: string, input: StaffFields, id?: number): Promise<SaveResult> {
  const existing = await db.select({ id: staff.id, name: staff.name }).from(staff).where(eq(staff.sandboxId, sandboxId));
  if (id !== undefined && !existing.some((s) => s.id === id)) return invalid(NOT_IN_COPY.staff);
  const clash = existing.find((s) => s.id !== id && sameName(s.name, input.name));
  if (clash) return invalid(`There's already a stylist called ${clash.name}.`, "name");

  const fields = { name: input.name, title: input.title, colour: input.colour };
  if (id === undefined && existing.length >= SETTINGS_CAPS.staff) return { status: "full" };
  let staffId: number;
  try {
    staffId = await writeStaff(db, sandboxId, fields, id);
  } catch (error) {
    if (nameClash(error)) return invalid(`There's already a stylist called ${input.name}.`, "name");
    throw error;
  }
  await replaceLinks(db, sandboxId, { staffId }, await idsInCopy(db, services, sandboxId, input.serviceIds));
  await replaceHours(db, sandboxId, staffId, input.hours);
  return { status: "saved", id: staffId };
}

/** Writes a new stylist with the next id, or changes one; returns their id. */
async function writeStaff(db: Db, sandboxId: string, fields: { name: string; title: string; colour: string }, id?: number) {
  let staffId = id;
  if (staffId === undefined) {
    staffId = await withNextId(async () => {
      const [next] = await db
        .select({
          id: sql<number>`coalesce(max(${staff.id}), 0)::int + 1`,
          position: sql<number>`coalesce(max(${staff.position}), 0)::int + 1`,
        })
        .from(staff)
        .where(eq(staff.sandboxId, sandboxId));
      await db.insert(staff).values({ sandboxId, id: next.id, position: next.position, active: true, ...fields });
      return next.id;
    });
  } else {
    await db
      .update(staff)
      .set(fields)
      .where(and(eq(staff.sandboxId, sandboxId), eq(staff.id, staffId)));
  }
  return staffId;
}

const upcomingFor = (sandboxId: string, staffId: number, now: Date) =>
  and(
    eq(appointments.sandboxId, sandboxId),
    eq(appointments.staffId, staffId),
    eq(appointments.status, "booked"),
    gt(appointments.startsAt, now),
  );

/**
 * Makes a stylist active or inactive. Inactive needs no upcoming bookings: the update itself checks, so a booking
 * made between the count and the change can't slip through the count.
 */
export async function setStaffActive(
  db: Db,
  sandboxId: string,
  id: number,
  active: boolean,
  now: Date,
): Promise<SettingResult> {
  const [member] = await db
    .select({ name: staff.name })
    .from(staff)
    .where(and(eq(staff.sandboxId, sandboxId), eq(staff.id, id)));
  if (!member) return invalid(NOT_IN_COPY.staff);
  const updated = await db
    .update(staff)
    .set({ active })
    .where(
      and(
        eq(staff.sandboxId, sandboxId),
        eq(staff.id, id),
        active
          ? undefined
          : sql`not exists (select 1 from ${appointments} where ${upcomingFor(sandboxId, id, now)})`,
      ),
    )
    .returning({ id: staff.id });
  if (updated.length > 0) return { status: "saved" };
  const [{ upcoming }] = await db.select({ upcoming: count() }).from(appointments).where(upcomingFor(sandboxId, id, now));
  const noun = upcoming === 1 ? "appointment" : "appointments";
  return invalid(`Move or cancel ${firstName(member.name)}'s ${upcoming} upcoming ${noun} first.`);
}

/** Sets the studio's week: opening and closing times per weekday, null on a closed day. */
export async function saveOpeningHours(db: Db, sandboxId: string, hours: WeekHours): Promise<void> {
  await db
    .insert(openingHours)
    .values(hours.map((span, weekday) => ({ sandboxId, weekday, opens: span?.starts ?? null, closes: span?.ends ?? null })))
    .onConflictDoUpdate({
      target: [openingHours.sandboxId, openingHours.weekday],
      set: { opens: sql`excluded.opens`, closes: sql`excluded.closes` },
    });
}

/**
 * Closes the studio for a day (`staffId` null) or gives a stylist a day off, from today to 90 days ahead. The day's
 * bookings stay; the result says how many there are (the stylist's own, for a day off) so they can be moved.
 */
export async function addClosure(db: Db, sandboxId: string, input: ClosureFields, now: Date): Promise<ClosureResult> {
  const today = studioDate(now);
  if (input.date < today || input.date > addDays(today, CLOSURE_DAYS_AHEAD)) {
    return invalid("Choose a date from today to 90 days ahead.", "date");
  }
  const [existing, members] = await Promise.all([
    db
      .select({ date: closures.date, staffId: closures.staffId })
      .from(closures)
      .where(eq(closures.sandboxId, sandboxId)),
    input.staffId === null
      ? Promise.resolve([])
      : db
          .select({ name: staff.name })
          .from(staff)
          .where(and(eq(staff.sandboxId, sandboxId), eq(staff.id, input.staffId))),
  ]);
  if (input.staffId !== null && members.length === 0) return invalid(NOT_IN_COPY.staff);
  if (existing.some((c) => c.date === input.date && c.staffId === input.staffId)) {
    return invalid(
      input.staffId === null ? "The studio is already closed that day." : `${firstName(members[0].name)} is already off that day.`,
      "date",
    );
  }
  if (existing.length >= SETTINGS_CAPS.closures) return { status: "full" };

  await withNextId(async () => {
    const [next] = await db
      .select({ id: sql<number>`coalesce(max(${closures.id}), 0)::int + 1` })
      .from(closures)
      .where(eq(closures.sandboxId, sandboxId));
    await db
      .insert(closures)
      .values({ sandboxId, id: next.id, date: input.date, staffId: input.staffId, reason: input.reason });
  });
  const [{ bookings }] = await db
    .select({ bookings: count() })
    .from(appointments)
    .where(
      and(
        eq(appointments.sandboxId, sandboxId),
        eq(appointments.status, "booked"),
        gte(appointments.startsAt, atStudioTime(input.date, 0)),
        lt(appointments.startsAt, atStudioTime(addDays(input.date, 1), 0)),
        input.staffId === null ? undefined : eq(appointments.staffId, input.staffId),
      ),
    );
  return { status: "added", bookingsThatDay: bookings };
}

/** Removes a closure or day off. False when it isn't in the copy (already removed, or forged). */
export async function removeClosure(db: Db, sandboxId: string, id: number): Promise<boolean> {
  const rows = await db
    .delete(closures)
    .where(and(eq(closures.sandboxId, sandboxId), eq(closures.id, id)))
    .returning({ id: closures.id });
  return rows.length > 0;
}
