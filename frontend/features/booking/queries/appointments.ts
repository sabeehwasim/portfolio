import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appointments, staff } from "@/db/schema";

/** One appointment as the booking and staff pages show it, with its stylist. */
export type AppointmentView = Omit<typeof appointments.$inferSelect, "sandboxId"> & {
  staffName: string;
  staffColour: string;
  durationMinutes: number;
};

/** The appointment with this reference in the visitor's copy, or null. */
export async function findAppointment(db: Db, sandboxId: string, ref: string): Promise<AppointmentView | null> {
  const [row] = await db
    .select({ appointment: appointments, staffName: staff.name, staffColour: staff.colour })
    .from(appointments)
    .innerJoin(staff, and(eq(staff.sandboxId, appointments.sandboxId), eq(staff.id, appointments.staffId)))
    .where(and(eq(appointments.sandboxId, sandboxId), eq(appointments.ref, ref)));
  if (!row) return null;
  const appointment = row.appointment;
  return {
    id: appointment.id,
    ref: appointment.ref,
    serviceId: appointment.serviceId,
    staffId: appointment.staffId,
    startsAt: appointment.startsAt,
    endsAt: appointment.endsAt,
    status: appointment.status,
    priceCents: appointment.priceCents,
    serviceName: appointment.serviceName,
    customerName: appointment.customerName,
    customerEmail: appointment.customerEmail,
    customerPhone: appointment.customerPhone,
    note: appointment.note,
    bookedAt: appointment.bookedAt,
    changedAt: appointment.changedAt,
    changedBy: appointment.changedBy,
    cancelledAt: appointment.cancelledAt,
    cancelledBy: appointment.cancelledBy,
    staffName: row.staffName,
    staffColour: row.staffColour,
    durationMinutes: Math.round((appointment.endsAt.getTime() - appointment.startsAt.getTime()) / 60_000),
  };
}
