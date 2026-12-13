import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Project #9, the Fernlow booking demo. Every visitor gets a private copy ("sandbox") of a generated hair studio.
 * Rows are keyed by (sandbox, id), so ids repeat across copies and every query must filter by the session's
 * sandbox; deleting a sandbox cascades to its whole copy.
 *
 * Times of day (opening hours, shifts) are minutes after the studio's midnight; weekdays run 0 (Monday) to 6
 * (Sunday). The migration adds one rule Drizzle can't write: `appointments_no_overlap`, an exclusion constraint that
 * refuses two booked, done or no-show appointments for one stylist at the same time.
 */
export const booking = pgSchema("booking");

export const APPOINTMENT_STATUSES = ["booked", "done", "no_show", "cancelled"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export const EMAIL_KINDS = ["confirmed", "changed", "cancelled"] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];
export const CHANGE_PARTIES = ["customer", "studio"] as const;
export type ChangeParty = (typeof CHANGE_PARTIES)[number];

export const appointmentStatus = booking.enum("appointment_status", APPOINTMENT_STATUSES);
export const emailKind = booking.enum("email_kind", EMAIL_KINDS);
export const changeParty = booking.enum("change_party", CHANGE_PARTIES);

/** One visitor's copy. `readyAt` stays null until every row is in, so a half-made copy is never used. */
export const bookingSandboxes = booking.table("sandboxes", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  readyAt: timestamp("ready_at", { withTimezone: true }),
});

const sandboxId = () =>
  uuid("sandbox_id")
    .notNull()
    .references(() => bookingSandboxes.id, { onDelete: "cascade" });

/** The indexes that keep names unique in a copy; settings.ts answers a clash on them as a name problem. */
export const SERVICE_NAME_UNIQUE = "services_sandbox_name_unique";
export const STAFF_NAME_UNIQUE = "staff_sandbox_name_unique";

export const services = booking.table(
  "services",
  {
    sandboxId: sandboxId(),
    id: integer("id").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull().default(""),
    durationMinutes: smallint("duration_minutes").notNull(),
    priceCents: integer("price_cents").notNull(),
    /** Hidden services can't be booked; they are never deleted, so past bookings keep them. */
    hidden: boolean("hidden").notNull().default(false),
    position: smallint("position").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.id] }),
    // One name per service in a copy, whatever its case, even when two saves arrive at once.
    uniqueIndex(SERVICE_NAME_UNIQUE).on(t.sandboxId, sql`lower(${t.name})`),
  ],
);

export const staff = booking.table(
  "staff",
  {
    sandboxId: sandboxId(),
    id: integer("id").notNull(),
    name: text("name").notNull(),
    title: text("title").notNull(),
    /** A name from the stylist palette (see features/booking/staff-colours.ts), not a CSS colour. */
    colour: text("colour").notNull(),
    active: boolean("active").notNull().default(true),
    position: smallint("position").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.id] }),
    // One name per stylist in a copy, whatever its case, even when two saves arrive at once.
    uniqueIndex(STAFF_NAME_UNIQUE).on(t.sandboxId, sql`lower(${t.name})`),
  ],
);

/** Which stylist does which service. Composite keys keep a link inside its own copy. */
export const staffServices = booking.table(
  "staff_services",
  {
    sandboxId: sandboxId(),
    staffId: integer("staff_id").notNull(),
    serviceId: integer("service_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.staffId, t.serviceId] }),
    foreignKey({ columns: [t.sandboxId, t.staffId], foreignColumns: [staff.sandboxId, staff.id] }).onDelete("cascade"),
    foreignKey({ columns: [t.sandboxId, t.serviceId], foreignColumns: [services.sandboxId, services.id] }).onDelete(
      "cascade",
    ),
  ],
);

/** The studio's week: both times null on a closed weekday. */
export const openingHours = booking.table(
  "opening_hours",
  {
    sandboxId: sandboxId(),
    weekday: smallint("weekday").notNull(),
    opens: smallint("opens"),
    closes: smallint("closes"),
  },
  (t) => [primaryKey({ columns: [t.sandboxId, t.weekday] })],
);

/** A stylist's shift on one weekday. No row means they don't work that weekday. */
export const staffHours = booking.table(
  "staff_hours",
  {
    sandboxId: sandboxId(),
    staffId: integer("staff_id").notNull(),
    weekday: smallint("weekday").notNull(),
    starts: smallint("starts").notNull(),
    ends: smallint("ends").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.staffId, t.weekday] }),
    foreignKey({ columns: [t.sandboxId, t.staffId], foreignColumns: [staff.sandboxId, staff.id] }).onDelete("cascade"),
  ],
);

/** A date the whole studio is closed (no stylist) or one stylist is off. */
export const closures = booking.table(
  "closures",
  {
    sandboxId: sandboxId(),
    id: integer("id").notNull(),
    /** A studio-local (New York) date. */
    date: date("date", { mode: "string" }).notNull(),
    staffId: integer("staff_id"),
    reason: text("reason").notNull().default(""),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.id] }),
    foreignKey({ columns: [t.sandboxId, t.staffId], foreignColumns: [staff.sandboxId, staff.id] }).onDelete("cascade"),
  ],
);

export const appointments = booking.table(
  "appointments",
  {
    sandboxId: sandboxId(),
    id: integer("id").notNull(),
    /** Six characters without look-alikes, unique in the copy, such as "K7QM4X". */
    ref: text("ref").notNull(),
    serviceId: integer("service_id").notNull(),
    staffId: integer("staff_id").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: appointmentStatus("status").notNull(),
    /** The price and the service's name as booked, so later changes to the service don't rewrite history. */
    priceCents: integer("price_cents").notNull(),
    serviceName: text("service_name").notNull(),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    customerPhone: text("customer_phone"),
    note: text("note"),
    bookedAt: timestamp("booked_at", { withTimezone: true }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }),
    changedBy: changeParty("changed_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: changeParty("cancelled_by"),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.id] }),
    unique("appointments_sandbox_ref_unique").on(t.sandboxId, t.ref),
    foreignKey({ columns: [t.sandboxId, t.staffId], foreignColumns: [staff.sandboxId, staff.id] }).onDelete("cascade"),
    foreignKey({ columns: [t.sandboxId, t.serviceId], foreignColumns: [services.sandboxId, services.id] }).onDelete(
      "cascade",
    ),
    check("appointments_ends_after_starts", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

/** What the demo "sent": each email frozen as it was when sent, shown in the Sent emails view. */
export const emails = booking.table(
  "emails",
  {
    sandboxId: sandboxId(),
    id: integer("id").notNull(),
    appointmentId: integer("appointment_id").notNull(),
    kind: emailKind("kind").notNull(),
    toName: text("to_name").notNull(),
    toEmail: text("to_email").notNull(),
    subject: text("subject").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
    details: jsonb("details").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sandboxId, t.id] }),
    foreignKey({
      columns: [t.sandboxId, t.appointmentId],
      foreignColumns: [appointments.sandboxId, appointments.id],
    }).onDelete("cascade"),
  ],
);
