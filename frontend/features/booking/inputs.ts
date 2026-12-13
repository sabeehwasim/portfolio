import { z } from "zod";
import { CATEGORIES } from "./data/studio";
import { isStaffColour, type StaffColour } from "./staff-colours";

/**
 * What the booking demo's forms may send. Server actions are public POST endpoints, so every field is checked here
 * before anything reaches the database; messages are in words a visitor can act on.
 */

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === "" ? null : value));

export const customerInput = z.object({
  name: z.string().trim().min(2, "Enter your name (2 to 60 characters).").max(60, "Enter your name (2 to 60 characters)."),
  email: z.string().trim().max(254, "Enter a valid email address.").pipe(z.email("Enter a valid email address.")),
  phone: optionalText(30, "Keep the phone number to 30 characters."),
  note: optionalText(300, "Keep the note to 300 characters."),
});
export type Customer = z.infer<typeof customerInput>;

const QUARTER_MS = 15 * 60_000;

/** A start time as the time buttons send it: an ISO instant on the quarter hour. */
export const startInput = z
  .string()
  .max(40)
  .transform((value) => new Date(value))
  .refine((date) => !Number.isNaN(date.getTime()) && date.getTime() % QUARTER_MS === 0, "Choose one of the times.");

/** "any", or a stylist's id. */
export const whoInput = z.union([z.literal("any"), z.coerce.number().int().positive().max(1_000_000)]);

/** A row id from a form or the address. */
export const idInput = z.coerce.number().int().positive().max(1_000_000);

/** A booking reference: six characters without look-alikes. */
export const refInput = z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/);

export type ChangeBy = "customer" | "studio";

/** A whole number from a form field (digits only) or from code, from `min` to `max` in steps of `step`. */
const wholeNumber = (min: number, max: number, step: number, message: string) =>
  z
    .union([z.number(), z.string().trim().regex(/^\d{1,6}$/, message).transform(Number)], { message })
    .pipe(
      z
        .number()
        .int(message)
        .min(min, message)
        .max(max, message)
        .refine((n) => n % step === 0, message),
    );

/** A checkbox: "on" when ticked, missing when not; `true`/`false` from code. */
const checkbox = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => value === true || value === "on");

/** Ids picked from a list of checkboxes, without repeats. */
const idList = z
  .array(z.coerce.number().int().positive().max(1_000_000))
  .max(50)
  .default([])
  .transform((ids) => [...new Set(ids)]);

const nameOf = (what: string) => {
  const message = `Use 2 to 40 characters for the ${what}.`;
  return z.string().trim().min(2, message).max(40, message);
};

export const serviceInput = z.object({
  name: nameOf("name"),
  category: z.enum(CATEGORIES, { message: "Choose a category." }),
  description: z.string().trim().max(120, "Keep the description to 120 characters."),
  durationMinutes: wholeNumber(15, 240, 15, "Choose a length from 15 minutes to 4 hours."),
  priceDollars: wholeNumber(0, 1000, 1, "Enter a price in whole dollars, from 0 to 1,000."),
  staffIds: idList,
  hidden: checkbox,
});
export type ServiceFields = z.output<typeof serviceInput>;

const HOURS_MESSAGE = "Choose times from 6:00 AM to 10:00 PM.";
const minuteOfDay = wholeNumber(6 * 60, 22 * 60, 15, HOURS_MESSAGE);

/** One day's hours, in minutes after midnight, ending after they start. */
const span = z
  .object({ starts: minuteOfDay, ends: minuteOfDay })
  .refine((s) => s.ends > s.starts, "Make the end time later than the start time.");

/** A week of hours, Monday first; null on a day off or a closed day. */
export const openingHoursInput = z.array(span.nullable()).length(7);
export type WeekHours = z.output<typeof openingHoursInput>;

export const staffInput = z.object({
  name: nameOf("name"),
  title: nameOf("title"),
  colour: z.custom<StaffColour>((value) => typeof value === "string" && isStaffColour(value), "Choose a colour."),
  serviceIds: idList,
  hours: openingHoursInput,
});
export type StaffFields = z.output<typeof staffInput>;

/** A studio closure (no stylist) or a stylist's day off. The date's range is checked against the clock later. */
export const closureInput = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "Choose a date."),
  staffId: z.union([z.null(), idInput]).default(null),
  reason: z.string().trim().max(60, "Keep the reason to 60 characters."),
});
export type ClosureFields = z.output<typeof closureInput>;
