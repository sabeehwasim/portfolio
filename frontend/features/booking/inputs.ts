import { z } from "zod";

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
