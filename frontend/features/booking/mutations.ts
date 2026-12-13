import { and, count, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appointments, bookingSandboxes, emails } from "@/db/schema";
import type { ChangeParty, EmailKind } from "@/db/schema/booking";
import { EXCLUSION_VIOLATION, pgErrorCode, UNIQUE_VIOLATION } from "@/lib/pg-errors";
import { type EmailDetails, emailDetails, emailSubject } from "./emails/details";
import { newRef } from "./generator";
import type { Customer } from "./inputs";
import { type AppointmentView, findAppointment } from "./queries/appointments";
import { loadSchedule } from "./queries/schedule";
import { listBookableServices, listStaff } from "./queries/services";
import {
  CUSTOMER_NOTICE_MINUTES,
  customerWindow,
  freeTimes,
  type Schedule,
  type ServiceLength,
  staffWindow,
  type Who,
  type Window,
} from "./slots";
import { studioDate } from "./time";

/**
 * Every change to an appointment, each written in one statement together with the email it sends, so neither exists
 * without the other (Neon's HTTP driver has no multi-statement transactions). The database's exclusion constraint has
 * the last word on double bookings: a refused write means someone took the time first.
 */

/** New bookings one copy may take, so one visitor can't grow a copy without end. */
export const NEW_BOOKINGS_CAP = 200;
/** Emails one copy may hold: every booking, change and cancellation sends one, so this bounds the changes too. */
export const EMAILS_CAP = 500;

export const LOCKED = {
  notice: "This appointment starts in less than 2 hours, so it can't be changed online.",
  started: "This appointment has already started.",
  cancelled: "This appointment has been cancelled.",
  notStarted: "This appointment hasn't started yet.",
  notMarked: "This appointment isn't marked yet.",
} as const;

export type BookResult =
  | { status: "booked"; ref: string }
  | { status: "taken" }
  | { status: "unavailable" }
  | { status: "full"; limit: "bookings" | "emails" };
export type ChangeResult =
  | { status: "changed" }
  | { status: "same" }
  | { status: "taken" }
  | { status: "unavailable" }
  | { status: "locked"; reason: string }
  | { status: "missing" }
  | { status: "full" };
export type CancelResult =
  | { status: "cancelled" }
  | { status: "locked"; reason: string }
  | { status: "missing" }
  | { status: "full" };
export type MarkResult = { status: "marked" } | { status: "locked"; reason: string } | { status: "missing" };

const MINUTE_MS = 60_000;
const ATTEMPTS = 3;

export type Verdict = { status: "free"; staffIds: number[] } | { status: "taken" } | { status: "unavailable" };

/**
 * Whether `startsAt` can be booked now: free (with the stylists to try, in order), taken (the time would do, but it
 * is booked), or unavailable (not a time this service can ever have there: off the quarter hour, outside the window,
 * a closed day, a stylist who doesn't do it).
 */
export function findTime(
  schedule: Schedule,
  service: ServiceLength,
  startsAt: Date,
  who: Who,
  window: Window,
  ignoreAppointmentId?: number,
): Verdict {
  const date = studioDate(startsAt);
  const same = (t: { startsAt: Date }) => t.startsAt.getTime() === startsAt.getTime();
  const free = freeTimes(schedule, service, date, who, window, ignoreAppointmentId).find(same);
  if (free) return { status: "free", staffIds: free.staffIds };
  const open = freeTimes({ ...schedule, appointments: [] }, service, date, who, window).some(same);
  return { status: open ? "taken" : "unavailable" };
}

/** How many bookings were made in the copy after it was made. */
async function newBookingCount(db: Db, sandboxId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(appointments)
    .innerJoin(bookingSandboxes, eq(bookingSandboxes.id, appointments.sandboxId))
    .where(and(eq(appointments.sandboxId, sandboxId), gt(appointments.bookedAt, bookingSandboxes.createdAt)));
  return row.n;
}

/** Whether the copy holds as many emails as it may. */
async function emailsFull(db: Db, sandboxId: string): Promise<boolean> {
  const [row] = await db.select({ n: count() }).from(emails).where(eq(emails.sandboxId, sandboxId));
  return row.n >= EMAILS_CAP;
}

/** The email part of a statement: one row in `emails` for each appointment id the statement's `changed` CTE returns. */
function emailInsert(sandboxId: string, kind: EmailKind, to: { name: string; email: string }, details: EmailDetails, now: Date) {
  return sql`insert into ${emails} (sandbox_id, id, appointment_id, kind, to_name, to_email, subject, sent_at, details)
    select ${sandboxId}::uuid,
      (select coalesce(max(id), 0) + 1 from ${emails} where sandbox_id = ${sandboxId}::uuid),
      changed.id, ${kind}::booking.email_kind, ${to.name}::text, ${to.email}::text, ${emailSubject(kind)}::text,
      ${now.toISOString()}::timestamptz, ${JSON.stringify(details)}::jsonb
    from changed
    returning appointment_id`;
}

async function rowsOf(db: Db, statement: ReturnType<typeof sql>): Promise<unknown[]> {
  const result = (await db.execute(statement)) as unknown as { rows: unknown[] };
  return result.rows;
}

/**
 * Runs a statement, trying again when another write in the same copy took the next id first (a unique violation).
 * Returns null when the exclusion constraint refused it.
 */
async function withRetries(write: () => Promise<unknown[]>): Promise<unknown[] | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await write();
    } catch (error) {
      const code = pgErrorCode(error);
      if (code === EXCLUSION_VIOLATION) return null;
      if (code !== UNIQUE_VIOLATION || attempt >= ATTEMPTS) throw error;
    }
  }
}

/** Books a service with a stylist, or with anyone free, for a customer, and sends the confirmation. */
export async function bookAppointment(
  db: Db,
  sandboxId: string,
  input: { serviceId: number; who: Who; startsAt: Date; customer: Customer },
  now: Date,
): Promise<BookResult> {
  const service = (await listBookableServices(db, sandboxId)).find((s) => s.id === input.serviceId);
  if (!service || (input.who !== "any" && !service.staffIds.includes(input.who))) return { status: "unavailable" };
  const date = studioDate(input.startsAt);
  const [schedule, members] = await Promise.all([loadSchedule(db, sandboxId, date, date), listStaff(db, sandboxId)]);
  const verdict = findTime(schedule, service, input.startsAt, input.who, customerWindow(now));
  if (verdict.status !== "free") return { status: verdict.status };
  if ((await newBookingCount(db, sandboxId)) >= NEW_BOOKINGS_CAP) return { status: "full", limit: "bookings" };
  if (await emailsFull(db, sandboxId)) return { status: "full", limit: "emails" };

  const startsAt = input.startsAt;
  const endsAt = new Date(startsAt.getTime() + service.durationMinutes * MINUTE_MS);
  const { customer } = input;
  for (const staffId of verdict.staffIds) {
    let ref = "";
    const written = await withRetries(() => {
      ref = newRef(Math.random);
      const details = emailDetails({
        customerName: customer.name,
        serviceName: service.name,
        staffName: members.find((m) => m.id === staffId)?.name ?? "",
        startsAt,
        endsAt,
        priceCents: service.priceCents,
        ref,
      });
      return rowsOf(
        db,
        sql`with changed as (
          insert into ${appointments} (sandbox_id, id, ref, service_id, staff_id, starts_at, ends_at, status,
            price_cents, service_name, customer_name, customer_email, customer_phone, note, booked_at)
          select ${sandboxId}::uuid, coalesce(max(id), 0) + 1, ${ref}::text, ${service.id}::int, ${staffId}::int,
            ${startsAt.toISOString()}::timestamptz, ${endsAt.toISOString()}::timestamptz, 'booked',
            ${service.priceCents}::int, ${service.name}::text, ${customer.name}::text, ${customer.email}::text,
            ${customer.phone}::text, ${customer.note}::text, ${now.toISOString()}::timestamptz
          from ${appointments} where sandbox_id = ${sandboxId}::uuid
          returning id
        ) ${emailInsert(sandboxId, "confirmed", customer, details, now)}`,
      );
    });
    if (written) return { status: "booked", ref };
  }
  return { status: "taken" };
}

/** Why `by` can't change or cancel the appointment now, or null when they can. */
export function changeLock(a: AppointmentView, by: ChangeParty, now: Date): string | null {
  if (a.status === "cancelled") return LOCKED.cancelled;
  if (a.startsAt <= now || a.status !== "booked") return LOCKED.started;
  if (by === "customer" && a.startsAt.getTime() - now.getTime() < CUSTOMER_NOTICE_MINUTES * MINUTE_MS) {
    return LOCKED.notice;
  }
  return null;
}

/** What to say when a write found the appointment already changed under it. */
async function lockedNow(db: Db, sandboxId: string, ref: string, by: ChangeParty, now: Date) {
  const a = await findAppointment(db, sandboxId, ref);
  return { status: "locked" as const, reason: (a && changeLock(a, by, now)) ?? LOCKED.cancelled };
}

/**
 * Moves a booking to a new time, with the same stylist or anyone free, and sends "Booking changed". Customers can
 * only move it until 2 hours before it starts, to a time in their window; staff until it starts, to any time in theirs.
 */
export async function changeAppointment(
  db: Db,
  sandboxId: string,
  ref: string,
  { startsAt, who }: { startsAt: Date; who: Who },
  by: ChangeParty,
  now: Date,
): Promise<ChangeResult> {
  const a = await findAppointment(db, sandboxId, ref);
  if (!a) return { status: "missing" };
  const lock = changeLock(a, by, now);
  if (lock) return { status: "locked", reason: lock };
  if (startsAt.getTime() === a.startsAt.getTime() && (who === "any" || who === a.staffId)) return { status: "same" };
  const date = studioDate(startsAt);
  const [schedule, members] = await Promise.all([loadSchedule(db, sandboxId, date, date), listStaff(db, sandboxId)]);
  const window = by === "customer" ? customerWindow(now) : staffWindow(now);
  const service = { id: a.serviceId, durationMinutes: a.durationMinutes };
  const verdict = findTime(schedule, service, startsAt, who, window, a.id);
  if (verdict.status !== "free") return { status: verdict.status };
  if (await emailsFull(db, sandboxId)) return { status: "full" };

  const endsAt = new Date(startsAt.getTime() + a.durationMinutes * MINUTE_MS);
  for (const staffId of verdict.staffIds) {
    const details = emailDetails(
      { ...a, staffName: members.find((m) => m.id === staffId)?.name ?? "", startsAt, endsAt },
      { previous: { startsAt: a.startsAt, endsAt: a.endsAt } },
    );
    const written = await withRetries(() =>
      rowsOf(
        db,
        sql`with changed as (
          update ${appointments} set staff_id = ${staffId}::int, starts_at = ${startsAt.toISOString()}::timestamptz,
            ends_at = ${endsAt.toISOString()}::timestamptz, changed_at = ${now.toISOString()}::timestamptz,
            changed_by = ${by}::booking.change_party
          where sandbox_id = ${sandboxId}::uuid and id = ${a.id}::int and status = 'booked'
          returning id
        ) ${emailInsert(sandboxId, "changed", { name: a.customerName, email: a.customerEmail }, details, now)}`,
      ),
    );
    if (written === null) continue;
    if (written.length === 0) return lockedNow(db, sandboxId, ref, by, now);
    return { status: "changed" };
  }
  return { status: "taken" };
}

/** Cancels a booking, freeing its time, and sends "Booking cancelled". The same cut-offs as changing it. */
export async function cancelAppointment(
  db: Db,
  sandboxId: string,
  ref: string,
  by: ChangeParty,
  now: Date,
): Promise<CancelResult> {
  const a = await findAppointment(db, sandboxId, ref);
  if (!a) return { status: "missing" };
  const lock = changeLock(a, by, now);
  if (lock) return { status: "locked", reason: lock };
  if (await emailsFull(db, sandboxId)) return { status: "full" };
  const details = emailDetails(a, { by });
  const written = await withRetries(() =>
    rowsOf(
      db,
      sql`with changed as (
        update ${appointments} set status = 'cancelled', cancelled_at = ${now.toISOString()}::timestamptz,
          cancelled_by = ${by}::booking.change_party
        where sandbox_id = ${sandboxId}::uuid and id = ${a.id}::int and status = 'booked'
        returning id
      ) ${emailInsert(sandboxId, "cancelled", { name: a.customerName, email: a.customerEmail }, details, now)}`,
    ),
  );
  if (!written || written.length === 0) return lockedNow(db, sandboxId, ref, by, now);
  return { status: "cancelled" };
}

/**
 * Marks an appointment that has started as done or a no-show, or (`booked`) puts a marked one back to not marked.
 * Sends nothing.
 */
export async function markAppointment(
  db: Db,
  sandboxId: string,
  ref: string,
  to: "done" | "no_show" | "booked",
  now: Date,
): Promise<MarkResult> {
  const a = await findAppointment(db, sandboxId, ref);
  if (!a) return { status: "missing" };
  if (a.status === "cancelled") return { status: "locked", reason: LOCKED.cancelled };
  if (to === "booked" && a.status === "booked") return { status: "locked", reason: LOCKED.notMarked };
  if (to !== "booked" && a.startsAt > now) return { status: "locked", reason: LOCKED.notStarted };
  const updated = await db
    .update(appointments)
    .set({ status: to })
    .where(and(eq(appointments.sandboxId, sandboxId), eq(appointments.id, a.id), sql`${appointments.status} <> 'cancelled'`))
    .returning({ id: appointments.id });
  if (updated.length === 0) return { status: "locked", reason: LOCKED.cancelled };
  return { status: "marked" };
}
